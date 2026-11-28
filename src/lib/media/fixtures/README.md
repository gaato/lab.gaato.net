# Media fixtures

These small, original test files exercise progressive MP4, QuickTime metadata,
B-frame composition offsets, AAC, HEVC rotation, and fragmented MP4.
`vfr-jitter.mp4` is a silent 320×240 H.264 clip with alternating +4 ms
presentation jitter at about 30 fps and a 2.495989 s duration (last presentation timestamp plus its packet duration). It exercises exact
trim defaults and variable frame timing.

```sh
ffmpeg -f lavfi -i testsrc2=size=320x240:rate=30:duration=2 -f lavfi -i sine=frequency=440:sample_rate=44100:duration=2 -c:v libx264 -profile:v high -pix_fmt yuv420p -g 30 -bf 2 -b:v 200k -c:a aac -b:a 64k -ac 2 -movflags +faststart h264-aac.mp4
ffmpeg -f lavfi -i testsrc2=size=320x240:rate=30:duration=1 -c:v libx265 -tag:v hvc1 -pix_fmt yuv420p -b:v 150k -an h.mov
ffmpeg -display_rotation 90 -i h.mov -f lavfi -i sine=frequency=660:sample_rate=48000:duration=1 -c:v copy -c:a aac -b:a 48k -ac 1 -shortest hevc-rotated.mov
ffmpeg -f lavfi -i testsrc2=size=320x240:rate=30:duration=1 -c:v libx264 -pix_fmt yuv420p -b:v 100k -an -movflags +frag_keyframe+empty_moov fragmented.mp4
ffmpeg -f lavfi -i "testsrc2=size=320x240:rate=30:duration=2.5" -vf "settb=1/90000,setpts=(N/30+0.004*eq(mod(N\,2)\,1))/TB" -fps_mode passthrough -enc_time_base 1/90000 -video_track_timescale 90000 -c:v libx264 -pix_fmt yuv420p -b:v 150k -an -t 2.507 vfr-jitter.mp4
```

The libav fallback fixtures cover QuickTime Animation with alpha, Ut Video
with 16-bit and double-precision PCM in AVI, MPEG-TS with a nonzero clock
origin, anamorphic MPEG-2 with 32:27 SAR and 16:9 DAR, and H.264 with ALAC.

```sh
ffmpeg -f lavfi -i "testsrc2=size=96x64:rate=10:duration=1,format=argb,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(X,48),255,64)'" -c:v qtrle qtrle-argb.mov
ffmpeg -f lavfi -i testsrc2=size=96x64:rate=10:duration=1 -f lavfi -i sine=d=1:r=22050 -c:v utvideo -c:a pcm_s16le utvideo-pcm.avi
ffmpeg -f lavfi -i testsrc2=size=96x64:rate=10:duration=0.4 -f lavfi -i sine=d=0.4:r=22050 -c:v utvideo -c:a pcm_f64le utvideo-f64.avi
ffmpeg -f lavfi -i testsrc2=size=96x64:rate=25:duration=1 -f lavfi -i sine=d=1:r=48000 -c:v mpeg2video -b:v 200k -c:a mp2 -b:a 64k mpeg2-mp2.ts
ffmpeg -f lavfi -i testsrc2=size=96x64:rate=25:duration=1 -vf setsar=32/27 -c:v mpeg2video -b:v 200k -aspect 16:9 -an mpeg2-anamorphic.ts
ffmpeg -f lavfi -i testsrc2=size=96x64:rate=10:duration=1 -f lavfi -i sine=d=1:r=44100 -c:v libx264 -b:v 100k -c:a alac h264-alac.mov
```
