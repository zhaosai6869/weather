from PIL import Image, ImageDraw, ImageFont

src = r"d:\aiCode\weather\docs\images\desktop-settings-raw.png"
dst = r"d:\aiCode\weather\docs\images\desktop-settings.png"
im = Image.open(src).convert("RGB")
draw = ImageDraw.Draw(im)
# 遮盖 API Host / API Key，避免文档写入真实凭据
draw.rectangle((400, 168, 640, 198), fill=(255, 255, 255), outline=(230, 235, 242))
draw.rectangle((790, 168, 1045, 198), fill=(255, 255, 255), outline=(230, 235, 242))
try:
    font = ImageFont.truetype("msyh.ttc", 14)
except Exception:
    font = ImageFont.load_default()
draw.text((410, 174), "xxxxxx.xx.qweatherapi.com", fill=(80, 90, 110), font=font)
draw.text((800, 174), "****************", fill=(80, 90, 110), font=font)
im.save(dst)
print(dst, im.size)
