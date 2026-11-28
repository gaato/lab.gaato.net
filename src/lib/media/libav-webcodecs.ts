import type { CodecParameters } from './libav';

const hex = (byte: number) => byte.toString(16).padStart(2, '0');
const decimal = (value: number) => String(value).padStart(2, '0');

function annexBParameterSet(
	data: Uint8Array,
	isSps: (header: number) => boolean
) {
	let start = -1;
	for (let i = 2; i + 1 < data.length; i++) {
		if (data[i - 2] !== 0 || data[i - 1] !== 0 || data[i] !== 1) continue;
		if (start >= 0) return data.subarray(start, i - 2);
		if (isSps(data[i + 1])) start = i + 1;
	}
	return start < 0 ? undefined : data.subarray(start);
}

function hevcCodec(
	profileTier: number,
	compatibility: Uint8Array,
	constraints: Uint8Array,
	level: number
) {
	const space = ['', 'A', 'B', 'C'][profileTier >> 6];
	const profile = profileTier & 31;
	let flags = 0;
	for (const byte of [...compatibility].reverse()) {
		for (let bit = 0; bit < 8; bit++)
			flags = (flags << 1) | ((byte >> bit) & 1);
	}
	const tier = profileTier & 32 ? 'H' : 'L';
	const suffix = Array.from(constraints, hex)
		.join('.')
		.replace(/(?:^|\.)00(?:\.00)*$/u, '');
	return `hvc1.${space}${profile}.${(flags >>> 0).toString(16)}.${tier}${level}${suffix ? `.${suffix}` : ''}`;
}

export function videoDecoderConfig(
	name: string,
	params: CodecParameters,
	bitDepth: number,
	firstPacket?: Uint8Array
): VideoDecoderConfig | undefined {
	const extra = params.extradata;
	const dimensions = { codedWidth: params.width, codedHeight: params.height };
	const profile = params.profile ?? -1;
	const level = params.level ?? -1;
	switch (name) {
		case 'h264': {
			if (extra?.[0] === 1 && extra.length >= 7) {
				return {
					...dimensions,
					codec: `avc1.${Array.from(extra.subarray(1, 4), hex).join('')}`,
					description: extra
				};
			}
			const isSps = (header: number) => (header & 31) === 7;
			const sps =
				(extra && annexBParameterSet(extra, isSps)) ??
				(firstPacket && annexBParameterSet(firstPacket, isSps));
			const bytes =
				sps && sps.length >= 4
					? sps.subarray(1, 4)
					: [profile > 0 ? profile & 255 : 66, 0, level > 0 ? level : 40];
			return {
				...dimensions,
				codec: `avc1.${Array.from(bytes, hex).join('')}`
			};
		}
		case 'hevc': {
			if (extra?.[0] === 1 && extra.length >= 23) {
				const codec = hevcCodec(
					extra[1],
					extra.subarray(2, 6),
					extra.subarray(6, 12),
					extra[12]
				);
				return { ...dimensions, codec, description: extra };
			}
			const isSps = (header: number) => ((header >> 1) & 63) === 33;
			const sps =
				(extra && annexBParameterSet(extra, isSps)) ??
				(firstPacket && annexBParameterSet(firstPacket, isSps));
			// Skip the NAL header, then remove emulation-prevention bytes from the SPS.
			const rbsp = sps
				?.subarray(2)
				.filter(
					(byte, i, bytes) =>
						byte !== 3 || i < 2 || bytes[i - 1] !== 0 || bytes[i - 2] !== 0
				);
			const codec =
				rbsp && rbsp.length >= 13
					? hevcCodec(
							rbsp[1],
							rbsp.subarray(2, 6),
							rbsp.subarray(6, 12),
							rbsp[12]
						)
					: `hvc1.${profile > 0 ? profile : 1}.6.L${level > 0 ? level : 120}`;
			return { ...dimensions, codec };
		}
		case 'vp8':
			return { ...dimensions, codec: 'vp8' };
		case 'vp9': {
			// VP9 MP4 records pack bit depth in the high nibble of byte 3 (after profile and level).
			const record =
				extra?.length &&
				extra.length >= 8 &&
				(extra[2] >> 4 === 8 || extra[2] >> 4 === 10 || extra[2] >> 4 === 12)
					? extra
					: undefined;
			return {
				...dimensions,
				codec: `vp09.${decimal(record?.[0] ?? Math.max(0, profile))}.${decimal(record?.[1] || (level > 0 ? level : 10))}.${decimal(record ? record[2] >> 4 : bitDepth)}`
			};
		}
		case 'av1': {
			const record =
				extra?.[0] === 0x81 && extra.length >= 4 ? extra : undefined;
			const av1Profile = record ? record[1] >> 5 : Math.max(0, profile);
			const av1Level = record ? record[1] & 31 : Math.max(0, level);
			const tier = record && record[2] & 0x80 ? 'H' : 'M';
			const depth = record
				? record[2] & 0x20
					? 12
					: record[2] & 0x40
						? 10
						: 8
				: bitDepth;
			return {
				...dimensions,
				codec: `av01.${av1Profile}.${decimal(av1Level)}${tier}.${decimal(depth)}`
			};
		}
		default:
			return undefined;
	}
}
