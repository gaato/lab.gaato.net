import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

type PackageNotice = {
	name: string;
	packageName: string;
	licenseFile: string;
	license?: string;
	source: string;
};

const noticeFile = resolve('static/THIRD_PARTY_NOTICES.txt');
const sectionSeparator =
	'\n===============================================================================\n';
const packages: PackageNotice[] = [
	{
		name: 'Svelte',
		packageName: 'svelte',
		licenseFile: 'LICENSE.md',
		source: 'https://github.com/sveltejs/svelte'
	},
	{
		name: 'SvelteKit',
		packageName: '@sveltejs/kit',
		licenseFile: 'LICENSE',
		source: 'https://github.com/sveltejs/kit'
	},
	{
		name: 'Tailwind CSS',
		packageName: 'tailwindcss',
		licenseFile: 'LICENSE',
		source: 'https://github.com/tailwindlabs/tailwindcss'
	},
	{
		name: 'daisyUI',
		packageName: 'daisyui',
		licenseFile: 'LICENSE',
		source: 'https://github.com/saadeghi/daisyui'
	},
	...[
		'mediabunny',
		'@mediabunny/aac-encoder',
		'@mediabunny/ac3',
		'@mediabunny/prores'
	].map((packageName) => ({
		name: packageName,
		packageName,
		licenseFile: 'LICENSE',
		license: 'MPL-2.0',
		source: 'https://github.com/Vanilagy/mediabunny'
	})),
	{
		name: 'TurboRes',
		packageName: 'turbores',
		licenseFile: 'LICENSE',
		license: 'MPL-2.0',
		source: 'https://github.com/Vanilagy/turbores'
	}
];

function normalizeLicense(text: string): string {
	return text
		.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/gu, '$1 $2')
		.replace(/\s+/gu, ' ')
		.trim();
}

const notices = await readFile(noticeFile, 'utf8');
const failures: string[] = [];

for (const dependency of packages) {
	const packageDirectory = resolve('node_modules', dependency.packageName);
	const manifest = JSON.parse(
		await readFile(resolve(packageDirectory, 'package.json'), 'utf8')
	) as { license?: string };
	const expectedLicense = dependency.license ?? 'MIT';
	if (manifest.license !== expectedLicense) {
		failures.push(
			`${dependency.packageName} declares ${JSON.stringify(manifest.license)}, expected ${expectedLicense}`
		);
	}

	const sectionStart = notices.indexOf(
		`\n${dependency.name}\n${dependency.source}\n`
	);
	if (sectionStart === -1) {
		failures.push(
			`${dependency.name} and its source URL are missing from the notice file`
		);
		continue;
	}
	const sectionEnd = notices.indexOf(sectionSeparator, sectionStart + 1);
	const section = notices.slice(
		sectionStart,
		sectionEnd === -1 ? undefined : sectionEnd
	);
	await checkLicense(dependency.packageName, dependency.licenseFile, section);
}

async function checkLicense(
	packageName: string,
	licenseFile: string,
	section: string
) {
	const upstreamLicense = await readFile(
		resolve('node_modules', packageName, licenseFile),
		'utf8'
	);
	if (!normalizeLicense(section).includes(normalizeLicense(upstreamLicense))) {
		failures.push(
			`${packageName} is missing the installed ${licenseFile} text`
		);
	}
}

const ffmpeg = notices.slice(
	notices.indexOf('\nFFmpeg (bundled in the Mediabunny audio extensions)\n')
);
const ffmpegSource =
	'https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b';
if (!ffmpeg.split('\n').some((line) => line === ffmpegSource)) {
	failures.push('FFmpeg source URL is missing from the notice file');
}
for (const packageName of ['@mediabunny/aac-encoder', '@mediabunny/ac3']) {
	for (const filename of ['LICENSE.md', 'COPYING.LGPLv2.1']) {
		await checkLicense(packageName, `licenses/ffmpeg/${filename}`, ffmpeg);
	}
}

const libavHeading = '\nlibav.js 6.11.9.0.2 (lab1 decoder build)\n';
const libavNoticeIndex = notices.indexOf(libavHeading);
const libav = libavNoticeIndex < 0 ? '' : notices.slice(libavNoticeIndex);
for (const required of [
	'https://github.com/Yahweasel/libav.js/tree/v6.11.9.0.2',
	'Corresponding source: vendor/libav/Containerfile in https://github.com/gaato/lab.gaato.net and the source archive attached to its GitHub release libav-6.11.9.0.2-lab1',
	'FFmpeg 9.0.2 under LGPL-2.1-or-later',
	'libav.js JavaScript wrapper (ISC)',
	'Copyright (C) 2019-2025 Yahweasel',
	'zlib 1.3.2 (zlib license)',
	'(C) 1995-2022 Jean-loup Gailly and Mark Adler'
]) {
	if (!libav.includes(required))
		failures.push(`libav notice is missing: ${required}`);
}

if (failures.length > 0) {
	for (const failure of failures) console.error(`- ${failure}`);
	throw new Error(
		`Third-party notice check failed with ${failures.length} problem${failures.length === 1 ? '' : 's'}`
	);
}

console.log(`Third-party notices match ${packages.length} installed packages`);
