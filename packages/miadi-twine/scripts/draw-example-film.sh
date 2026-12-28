#!/usr/bin/env bash
# Draws the invented film of the example: 84 seconds, one plain colour for each of its three windows and a bar that
# grows with the time. The file is kept in git, because another version of ffmpeg may write other bytes.
set -euo pipefail
out=${1:?usage: scripts/draw-example-film.sh <file.mp4>}
ffmpeg -v error -y -f lavfi -i "color=c=0x6b4f35:s=320x180:r=5:d=26,format=yuv420p" -f lavfi -i "color=c=0x22303a:s=320x180:r=5:d=30,format=yuv420p" -f lavfi -i "color=c=0x3a4a2a:s=320x180:r=5:d=28,format=yuv420p" \
	-f lavfi -i "color=c=0xd4a843:s=320x8:r=5:d=84,format=yuv420p" -filter_complex "[0][1][2]concat=n=3:v=1[w];[w][3]overlay=x='-320+320*t/84':y=160:shortest=1" \
	-c:v libx264 -preset veryslow -crf 30 -pix_fmt yuv420p -threads 1 -fflags +bitexact -flags:v +bitexact -map_metadata -1 -movflags +faststart "$out"
