"""Generate local-only fixtures. Requires Pillow and fontTools; never ships fonts."""
from pathlib import Path
from PIL import Image, ImageDraw
from fontTools.ttLib import TTFont
import os, shutil
out=Path(".tools/appearance-fixtures")
out.mkdir(parents=True,exist_ok=True)
image=Image.new("RGB",(1280,720))
draw=ImageDraw.Draw(image)
for y in range(720):
    draw.line((0,y,1280,y),fill=(40+y//6,75+y//8,140+y//10))
for x in range(40,1280,220):
    draw.rectangle((x,40,x+65,680),fill=(240,192,94))
for ext in ["jpg","jpeg","png","webp"]:
    image.save(out / ("wallpaper."+ext))
font=Path(os.environ["WINDIR"])/"Fonts/segoeui.ttf"
shutil.copyfile(font,out/"study-font.ttf")
f=TTFont(font)
f.flavor="woff"
f.save(out/"study-font.woff")
(out/"broken.ttf").write_bytes(b"invalid font")
