// Subset of the libav.js 6.11.9 API used by the lab1 frontend.
export interface LibavFrontend {
	LibAV(options: {
		noworker: true;
		nothreads: true;
		base: string;
	}): Promise<Libav>;
}

export interface Stream {
	index: number;
	codecpar: number;
	codec_type: number;
	codec_id: number;
	time_base_num: number;
	time_base_den: number;
	duration: number;
}

export interface CodecParameters {
	format: number;
	extradata?: Uint8Array<ArrayBuffer>;
	bit_rate?: number;
	bit_ratehi?: number;
	profile?: number;
	level?: number;
	width?: number;
	height?: number;
	sample_rate?: number;
	channels?: number;
	coded_side_data?: { type: number; data: Uint8Array }[] | null;
}

export interface Packet {
	data: Uint8Array<ArrayBuffer>;
	pts?: number;
	ptshi?: number;
	dts?: number;
	dtshi?: number;
	duration?: number;
	durationhi?: number;
	flags?: number;
}

type AudioPlane =
	| Uint8Array
	| Int16Array
	| Int32Array
	| BigInt64Array
	| Float32Array
	| Float64Array;

export interface Frame {
	data: AudioPlane | AudioPlane[] | null;
	layout?: PlaneLayout[];
	pts?: number;
	ptshi?: number;
	best_effort_timestamp?: number;
	best_effort_timestamphi?: number;
	channels?: number;
	nb_samples?: number;
	sample_rate?: number;
}

export interface Libav {
	AVMEDIA_TYPE_VIDEO: number;
	AVMEDIA_TYPE_AUDIO: number;
	AV_PIX_FMT_RGBA: number;
	AV_SAMPLE_FMT_DBL: number;
	AV_SAMPLE_FMT_DBLP: number;
	AVERROR_EOF: number;
	EAGAIN: number;
	i64tof64(lo: number, hi: number): number;
	f64toi64(value: number): [number, number];
	mkreadaheadfile(name: string, file: Blob): Promise<void>;
	unlinkreadaheadfile(name: string): Promise<void>;
	ff_init_demuxer_file(name: string): Promise<[number, Stream[]]>;
	avformat_close_input_js(fmt: number): Promise<void>;
	AVFormatContext_duration(fmt: number): Promise<number>;
	AVFormatContext_durationhi(fmt: number): Promise<number>;
	avformat_seek_file_max(
		fmt: number,
		stream: number,
		lo: number,
		hi: number,
		flags: number
	): Promise<number>;
	av_packet_alloc(): Promise<number>;
	av_packet_free_js(packet: number): Promise<void>;
	ff_read_frame_multi(
		fmt: number,
		packet: number,
		options: { limit: number }
	): Promise<[number, Record<number, Packet[]>]>;
	ff_copyout_codecpar(codecpar: number): Promise<CodecParameters>;
	avcodec_alloc_context3(codec: number): Promise<number>;
	avcodec_parameters_to_context(ctx: number, codecpar: number): Promise<number>;
	AVCodecContext_sample_aspect_ratio_num(ctx: number): Promise<number>;
	AVCodecContext_sample_aspect_ratio_den(ctx: number): Promise<number>;
	avcodec_free_context_js(ctx: number): Promise<void>;
	avcodec_get_name(codec: number): Promise<string>;
	avcodec_find_decoder(codec: number): Promise<number>;
	av_pix_fmt_desc_get(format: number): Promise<number>;
	AVPixFmtDescriptor_flags(desc: number): Promise<number>;
	AVPixFmtDescriptor_comp_depth(
		desc: number,
		component: number
	): Promise<number>;
	ff_init_decoder(
		codec: number,
		options: { codecpar: number; time_base: [number, number] }
	): Promise<[number, number, number, number]>;
	ff_free_decoder(ctx: number, packet: number, frame: number): Promise<void>;
	ff_decode_multi(
		ctx: number,
		packet: number,
		frame: number,
		packets: Packet[],
		options: { fin: boolean }
	): Promise<Frame[]>;
	ff_decode_multi(
		ctx: number,
		packet: number,
		frame: number,
		packets: Packet[],
		options: { fin: boolean; copyoutFrame: 'ptr' }
	): Promise<number[]>;
	AVFrame_format(frame: number): Promise<number>;
	AVFrame_width(frame: number): Promise<number>;
	AVFrame_height(frame: number): Promise<number>;
	AVFrame_best_effort_timestamp(frame: number): Promise<number>;
	AVFrame_best_effort_timestamphi(frame: number): Promise<number>;
	av_frame_alloc(): Promise<number>;
	av_frame_unref(frame: number): Promise<void>;
	av_frame_free_js(frame: number): Promise<void>;
	ff_copyout_frame(frame: number): Promise<Frame>;
	sws_getContext(
		srcW: number,
		srcH: number,
		srcFormat: number,
		dstW: number,
		dstH: number,
		dstFormat: number,
		flags: number,
		srcFilter: number,
		dstFilter: number,
		param: number
	): Promise<number>;
	sws_scale_frame(context: number, dst: number, src: number): Promise<number>;
	sws_freeContext(context: number): Promise<void>;
}
