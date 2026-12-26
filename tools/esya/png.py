import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

if sys.argv[1] == 'maps':
    for path in sys.argv[2:]:
        sys.stdout.buffer.write(Image.open(path).convert('RGB').tobytes())
else:
    name, w, h, cols, rows, *names = sys.argv[1:]
    w, h, cols, rows = map(int, (w,h,cols,rows))
    im = Image.frombytes('RGB',(w*cols,h*rows),sys.stdin.buffer.read())
    im = im.resize((im.width//2,im.height//2), Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(im)
    font = ImageFont.load_default(size=14)
    for i, label in enumerate(names):
        draw.text(((i%cols)*w//2+9,(i//cols+1)*h//2-22),label,fill='#e1c9a4',font=font)
    im.save(Path(__file__).parent / 'bakis' / (name+'.png'))
