# 把本地 GetWeather 返回结果画成文档用截图，避免浏览器 JSON 页截成黑屏
import json
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

url = "http://127.0.0.1:17881/api/weather/GetWeather?weatherCode=101190801"
raw = json.loads(urllib.request.urlopen(url, timeout=10).read().decode("utf-8"))
item = raw["data"][0]
pretty = {
    "data": [
        {
            "weatherCode": item["weatherCode"],
            "CityName": item["CityName"],
            "cityName": item["cityName"],
            "province": item["province"],
            "now": item["now"],
            "daily": item["daily"],
            "AirNow": item["AirNow"],
            "warning": item["warning"],
        }
    ]
}
text = json.dumps(pretty, ensure_ascii=False, indent=2)
# daily 字符串较长，按宽度折行
font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 18)
title_font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 20)
lines = [
    "GET http://127.0.0.1:17881/api/weather/GetWeather?weatherCode=101190801",
    "",
]
for line in text.splitlines():
    while len(line) > 92:
        lines.append(line[:92])
        line = "    " + line[92:]
    lines.append(line)

width = 1180
line_h = 28
height = 36 + line_h * len(lines) + 24
img = Image.new("RGB", (width, height), "#1e1e1e")
draw = ImageDraw.Draw(img)
draw.text((20, 12), lines[0], fill="#9cdcfe", font=title_font)
y = 48
for line in lines[1:]:
    draw.text((20, y), line, fill="#d4d4d4", font=font)
    y += line_h

out = Path(r"d:\aiCode\weather\docs\images\getweather-json.png")
img.save(out)
print(out, img.size)
