import ctypes
from ctypes import wintypes
from PIL import Image
import os
import sys

user32 = ctypes.windll.user32
gdi32 = ctypes.windll.gdi32
PW_RENDERFULLCONTENT = 0x00000002

EnumWindows = user32.EnumWindows
EnumWindowsProc = ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
GetWindowText = user32.GetWindowTextW
GetWindowTextLength = user32.GetWindowTextLengthW
IsWindowVisible = user32.IsWindowVisible
GetWindowRect = user32.GetWindowRect
PrintWindow = user32.PrintWindow
GetDC = user32.GetDC
ReleaseDC = user32.ReleaseDC
CreateCompatibleDC = gdi32.CreateCompatibleDC
CreateCompatibleBitmap = gdi32.CreateCompatibleBitmap
SelectObject = gdi32.SelectObject
BitBlt = gdi32.BitBlt
DeleteObject = gdi32.DeleteObject
DeleteDC = gdi32.DeleteDC
SRCCOPY = 0x00CC0020


def window_title(hwnd):
    length = GetWindowTextLength(hwnd)
    buf = ctypes.create_unicode_buffer(length + 1)
    GetWindowText(hwnd, buf, length + 1)
    return buf.value


def find_window(title):
    found = []

    def callback(hwnd, _lparam):
        if IsWindowVisible(hwnd) and window_title(hwnd) == title:
            found.append(hwnd)
        return True

    EnumWindows(EnumWindowsProc(callback), 0)
    return found[0] if found else None


def capture(hwnd, path):
    rect = wintypes.RECT()
    GetWindowRect(hwnd, ctypes.byref(rect))
    width = rect.right - rect.left
    height = rect.bottom - rect.top
    hwnd_dc = GetDC(hwnd)
    mem_dc = CreateCompatibleDC(hwnd_dc)
    bmp = CreateCompatibleBitmap(hwnd_dc, width, height)
    SelectObject(mem_dc, bmp)
    ok = PrintWindow(hwnd, mem_dc, PW_RENDERFULLCONTENT)
    if not ok:
        BitBlt(mem_dc, 0, 0, width, height, hwnd_dc, 0, 0, SRCCOPY)

    class BITMAPINFOHEADER(ctypes.Structure):
        _fields_ = [
            ("biSize", wintypes.DWORD),
            ("biWidth", wintypes.LONG),
            ("biHeight", wintypes.LONG),
            ("biPlanes", wintypes.WORD),
            ("biBitCount", wintypes.WORD),
            ("biCompression", wintypes.DWORD),
            ("biSizeImage", wintypes.DWORD),
            ("biXPelsPerMeter", wintypes.LONG),
            ("biYPelsPerMeter", wintypes.LONG),
            ("biClrUsed", wintypes.DWORD),
            ("biClrImportant", wintypes.DWORD),
        ]

    bmi = BITMAPINFOHEADER()
    bmi.biSize = ctypes.sizeof(BITMAPINFOHEADER)
    bmi.biWidth = width
    bmi.biHeight = -height
    bmi.biPlanes = 1
    bmi.biBitCount = 32
    bmi.biCompression = 0
    buf = ctypes.create_string_buffer(width * height * 4)
    gdi32.GetDIBits(mem_dc, bmp, 0, height, buf, ctypes.byref(bmi), 0)
    img = Image.frombuffer("RGB", (width, height), buf, "raw", "BGRX", 0, 1)
    img.save(path)
    DeleteObject(bmp)
    DeleteDC(mem_dc)
    ReleaseDC(hwnd, hwnd_dc)
    print(path, width, height)


def main():
    title = sys.argv[1] if len(sys.argv) > 1 else "天气桌面服务"
    out = sys.argv[2] if len(sys.argv) > 2 else "window.png"
    hwnd = find_window(title)
    if not hwnd:
        raise SystemExit("window not found: " + title)
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    capture(hwnd, out)


if __name__ == "__main__":
    main()
