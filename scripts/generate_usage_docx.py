# 生成《天气桌面服务使用文档》Word 文件
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(r"d:\aiCode\weather")
IMG = ROOT / "docs" / "images"
OUT = ROOT / "docs" / "天气桌面服务使用文档.docx"

NAVY = RGBColor(0x1F, 0x3A, 0x5F)
GRAY = RGBColor(0x55, 0x55, 0x55)
RED = RGBColor(0xA3, 0x3B, 0x32)


def set_run_font(run, name="微软雅黑", size=11, bold=False, color=None, italic=False):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color is not None:
        run.font.color.rgb = color


def set_paragraph_spacing(p, before=0, after=8, line=22):
    pf = p.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing = Pt(line)
    pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY


def shade_cell(cell, hex_color):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), hex_color)
    shd.set(qn("w:val"), "clear")
    tcPr.append(shd)


def set_cell_border(cell):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcBorders = OxmlElement("w:tcBorders")
    for edge in ("top", "left", "bottom", "right"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), "4")
        el.set(qn("w:color"), "C5CDD6")
        tcBorders.append(el)
    tcPr.append(tcBorders)


def prevent_row_split(row):
    tr = row._tr
    trPr = tr.get_or_add_trPr()
    cant = OxmlElement("w:cantSplit")
    trPr.append(cant)


def add_bookmark(paragraph, name):
    """在段落上加书签，供文档内跳转。"""
    start = OxmlElement("w:bookmarkStart")
    start.set(qn("w:id"), str(abs(hash(name)) % 100000))
    start.set(qn("w:name"), name)
    end = OxmlElement("w:bookmarkEnd")
    end.set(qn("w:id"), str(abs(hash(name)) % 100000))
    paragraph._p.insert(0, start)
    paragraph._p.append(end)


def add_internal_link(paragraph, bookmark, text, *, size=11, bold=False):
    """插入跳到本文书签的链接。"""
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("w:anchor"), bookmark)
    hyperlink.set(qn("w:history"), "1")
    run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    rStyle = OxmlElement("w:rStyle")
    rStyle.set(qn("w:val"), "Hyperlink")
    rPr.append(rStyle)
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "1F4E79")
    rPr.append(color)
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    rPr.append(u)
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), str(size * 2))
    rPr.append(sz)
    szCs = OxmlElement("w:szCs")
    szCs.set(qn("w:val"), str(size * 2))
    rPr.append(szCs)
    rFonts = OxmlElement("w:rFonts")
    rFonts.set(qn("w:ascii"), "微软雅黑")
    rFonts.set(qn("w:hAnsi"), "微软雅黑")
    rFonts.set(qn("w:eastAsia"), "微软雅黑")
    rPr.append(rFonts)
    if bold:
        rPr.append(OxmlElement("w:b"))
    run.append(rPr)
    text_el = OxmlElement("w:t")
    text_el.set(qn("xml:space"), "preserve")
    text_el.text = text
    run.append(text_el)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


def add_external_link(paragraph, url, text, *, size=11):
    """插入可点击的外部地址。"""
    part = paragraph.part
    r_id = part.relate_to(
        url,
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
        is_external=True,
    )
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)
    run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    rStyle = OxmlElement("w:rStyle")
    rStyle.set(qn("w:val"), "Hyperlink")
    rPr.append(rStyle)
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "1F4E79")
    rPr.append(color)
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    rPr.append(u)
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), str(size * 2))
    rPr.append(sz)
    rFonts = OxmlElement("w:rFonts")
    rFonts.set(qn("w:ascii"), "微软雅黑")
    rFonts.set(qn("w:hAnsi"), "微软雅黑")
    rFonts.set(qn("w:eastAsia"), "微软雅黑")
    rPr.append(rFonts)
    run.append(rPr)
    text_el = OxmlElement("w:t")
    text_el.set(qn("xml:space"), "preserve")
    text_el.text = text
    run.append(text_el)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


class Doc:
    def __init__(self):
        self.doc = Document()
        section = self.doc.sections[0]
        section.page_width = Cm(21.0)
        section.page_height = Cm(29.7)
        section.left_margin = Cm(2.2)
        section.right_margin = Cm(2.2)
        section.top_margin = Cm(2.0)
        section.bottom_margin = Cm(2.0)
        self._setup_styles()
        self._setup_header_footer()

    def _setup_styles(self):
        normal = self.doc.styles["Normal"]
        normal.font.name = "微软雅黑"
        normal._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑")
        normal.font.size = Pt(11)
        for style_name, size in (("Heading 1", 16), ("Heading 2", 13), ("Heading 3", 12)):
            style = self.doc.styles[style_name]
            style.font.name = "微软雅黑"
            style._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑")
            style.font.size = Pt(size)
            style.font.bold = True
            style.font.color.rgb = NAVY

    def _setup_header_footer(self):
        header = self.doc.sections[0].header
        header.is_linked_to_previous = False
        p = header.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        run = p.add_run("天气桌面服务使用文档  ·  1.0.0")
        set_run_font(run, size=9, color=GRAY)

        footer = self.doc.sections[0].footer
        footer.is_linked_to_previous = False
        p = footer.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run("按实际使用过程整理，截图取自 2026-12-22 本机运行界面")
        set_run_font(run, size=9, color=GRAY)

    def h1(self, text, bookmark=None):
        p = self.doc.add_heading(text, level=1)
        set_paragraph_spacing(p, before=14, after=8, line=26)
        if bookmark:
            add_bookmark(p, bookmark)
        return p

    def h2(self, text, bookmark=None):
        p = self.doc.add_heading(text, level=2)
        set_paragraph_spacing(p, before=12, after=6, line=24)
        if bookmark:
            add_bookmark(p, bookmark)
        return p

    def h3(self, text):
        p = self.doc.add_heading(text, level=3)
        set_paragraph_spacing(p, before=10, after=4, line=22)
        return p

    def p(self, text, *, bold=False, color=None, size=11, after=8):
        para = self.doc.add_paragraph()
        set_paragraph_spacing(para, after=after)
        run = para.add_run(text)
        set_run_font(run, size=size, bold=bold, color=color)
        return para

    def mixed(self, parts, *, after=8):
        para = self.doc.add_paragraph()
        set_paragraph_spacing(para, after=after)
        for text, kwargs in parts:
            run = para.add_run(text)
            set_run_font(run, **kwargs)
        return para

    def jump_line(self, prefix, bookmark, link_text, suffix=""):
        para = self.doc.add_paragraph()
        set_paragraph_spacing(para, after=6)
        if prefix:
            run = para.add_run(prefix)
            set_run_font(run)
        add_internal_link(para, bookmark, link_text, bold=True)
        if suffix:
            run = para.add_run(suffix)
            set_run_font(run)
        return para

    def url_line(self, prefix, url):
        para = self.doc.add_paragraph()
        set_paragraph_spacing(para, after=4, line=20)
        para.paragraph_format.left_indent = Cm(0.75)
        run = para.add_run(prefix)
        set_run_font(run)
        add_external_link(para, url, url)
        return para

    def bullet(self, text, *, level=0):
        para = self.doc.add_paragraph(style="List Bullet")
        para.clear()
        para.paragraph_format.left_indent = Cm(0.75 + level * 0.5)
        set_paragraph_spacing(para, after=4, line=20)
        run = para.add_run(text)
        set_run_font(run)
        return para

    def numbered(self, index, text):
        para = self.doc.add_paragraph()
        para.paragraph_format.left_indent = Cm(0.75)
        set_paragraph_spacing(para, after=4, line=20)
        run = para.add_run(f"{index}. {text}")
        set_run_font(run)
        return para

    def code(self, text):
        para = self.doc.add_paragraph()
        set_paragraph_spacing(para, before=2, after=8, line=18)
        para.paragraph_format.left_indent = Cm(0.3)
        run = para.add_run(text)
        set_run_font(run, name="Consolas", size=9)
        # 中文仍走东亚字体，避免 Consolas 缺字
        run._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑")
        return para

    def caption(self, text):
        para = self.doc.add_paragraph()
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_paragraph_spacing(para, before=2, after=10, line=18)
        run = para.add_run(text)
        set_run_font(run, size=9, color=GRAY, italic=True)
        return para

    def image(self, name, caption, width=15.6):
        path = IMG / name
        if not path.exists():
            self.p(f"[缺少图片：{name}]", color=RED)
            return
        para = self.doc.add_paragraph()
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        # 图片段落不能用固定行距，否则 Word 会把图裁成一条细线
        para.paragraph_format.space_before = Pt(4)
        para.paragraph_format.space_after = Pt(2)
        para.paragraph_format.line_spacing = 1.0
        run = para.add_run()
        run.add_picture(str(path), width=Cm(width))
        self.caption(caption)

    def table(self, headers, rows, col_widths=None):
        table = self.doc.add_table(rows=1 + len(rows), cols=len(headers))
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = True
        for i, title in enumerate(headers):
            cell = table.rows[0].cells[i]
            cell.text = ""
            p = cell.paragraphs[0]
            run = p.add_run(title)
            set_run_font(run, size=10, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
            shade_cell(cell, "1F3A5F")
            set_cell_border(cell)
        prevent_row_split(table.rows[0])
        for r_idx, row in enumerate(rows):
            for c_idx, value in enumerate(row):
                cell = table.rows[r_idx + 1].cells[c_idx]
                cell.text = ""
                p = cell.paragraphs[0]
                run = p.add_run(str(value))
                set_run_font(run, size=9)
                if r_idx % 2 == 1:
                    shade_cell(cell, "F4F7FA")
                set_cell_border(cell)
            prevent_row_split(table.rows[r_idx + 1])
        if col_widths:
            for row in table.rows:
                for i, width in enumerate(col_widths):
                    row.cells[i].width = Cm(width)
        self.doc.add_paragraph()
        return table

    def save(self):
        OUT.parent.mkdir(parents=True, exist_ok=True)
        self.doc.save(OUT)
        print(OUT)


def build():
    d = Doc()

    title = d.doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_paragraph_spacing(title, before=36, after=8, line=32)
    run = title.add_run("天气桌面服务使用文档")
    set_run_font(run, size=22, bold=True, color=NAVY)

    sub = d.doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_paragraph_spacing(sub, after=4, line=22)
    run = sub.add_run("版本 1.0.0    整理日期 2026-12-22")
    set_run_font(run, size=12, color=GRAY)

    d.p(
        "本文按实际安装、配置、加城市、查接口、放到局域网服务器的顺序写。"
        "内容以当前程序界面和已经碰到的问题为准，不写未实现的功能。"
        "文中 API Host、API Key 均已遮盖，请勿把真实凭据写进对外文档或截图。"
    )

    d.h1("运维操作", bookmark="ops")
    d.p(
        "日常运维通常只做两件事：打开添加城市的页面，以及给业务系统提供查询地址。"
        "外网和内网都可以打开。当前服务器上的端口映射如下。"
    )
    d.table(
        ["用途", "外网地址", "内网地址", "映射关系"],
        [
            [
                "添加城市",
                "http://222.187.101.140:8884/",
                "http://192.168.1.88:17881/",
                "8884 → 192.168.1.88:17881",
            ],
            [
                "查询接口",
                "http://222.187.101.140:8883/",
                "http://192.168.1.88:17880/",
                "8883 → 192.168.1.88:17880",
            ],
        ],
        [2.6, 5.4, 4.6, 3.6],
    )
    d.p(
        "注意：这台服务器上管理页和接口端口与软件默认值对调了。"
        "软件默认是管理页 17880、接口 17881；当前服务器实际是管理页 17881、接口 17880。"
        "外网按上表访问即可，不要按软件默认端口去套。"
    )

    d.h2("添加城市")
    d.p("外网或内网用浏览器打开添加城市页面：")
    d.url_line("外网：", "http://222.187.101.140:8884/")
    d.url_line("内网：", "http://192.168.1.88:17881/")
    d.p(
        "打开后就是地区管理页。在输入框搜索城市，点下拉结果即可添加。"
        "添加成功后，列表里会出现 weatherCode，接口要用这个值查询。"
        "当前服务器已监控城市可先看列表，例如长治的 weatherCode 是 101100501。"
    )
    d.jump_line("添加步骤见：", "add_city", "6. 添加和管理地区")

    d.h2("接口对接")
    d.p("业务系统不要走管理页端口，查询走接口地址：")
    d.url_line("外网：", "http://222.187.101.140:8883/")
    d.url_line("内网：", "http://192.168.1.88:17880/")
    d.p(
        "对外主要直接用 GetWeather。先在添加城市页面确认 weatherCode，再请求："
    )
    d.url_line("外网示例：", "http://222.187.101.140:8883/api/weather/GetWeather?weatherCode=101100501")
    d.url_line("内网示例：", "http://192.168.1.88:17880/api/weather/GetWeather?weatherCode=101100501")
    d.p(
        "GetWeather 一次返回实时天气、每日预报、空气质量和预警。"
        "其中 now、daily、AirNow、warning 是 JSON 字符串，调用方需要先解析。"
        "如果业务只要其中一类，或要和风原文，可以按需求自行拼接其他接口，例如："
    )
    d.bullet("地区列表：/api/locations")
    d.bullet("实时天气原文：/api/weather/now?weatherCode=101100501")
    d.bullet("每日预报原文：/api/weather/daily?weatherCode=101100501")
    d.bullet("空气质量原文：/api/weather/air?weatherCode=101100501")
    d.bullet("天气预警原文：/api/weather/warning?weatherCode=101100501")
    d.p("这些接口都不鉴权，也没有 HTTPS。只给需要的系统使用。")
    d.jump_line("接口说明见：", "api_docs", "9. 对外查询接口")
    d.jump_line("GetWeather 字段和解析见：", "getweather", "9.3 GetWeather 怎么读")

    d.h1("1. 软件实际做什么")
    d.p(
        "这是一个 Windows 桌面程序。启动后在托盘常驻，按设定时间向和风天气拉取数据，写入本机 SQLite 文件，"
        "再通过两个本机端口对外提供页面和查询接口。"
    )
    d.bullet("拉取四类数据：实时天气、每日预报、空气质量、天气预警。四类各自有独立 cron，可分开改时间，也可手动刷新。")
    d.bullet("管理分两个入口：桌面窗口负责概览、系统设置、拉取日志、API 说明；浏览器用管理页地址打开后，只显示地区管理。")
    d.bullet("查询接口不鉴权，只读本地库，不在每次查询时再去请求和风。")
    d.bullet("地区必须先在管理页搜索并添加。接口只能查已经加入监控的城市。")
    d.p("当前版本没有这些能力：")
    d.bullet("没有登录页，也没有接口 Token。")
    d.bullet("没有 HTTPS。")
    d.bullet("没有天气展示大屏。页面只做配置、地区维护、日志和接口说明。")
    d.bullet("不会自动发现城市。没添加的 weatherCode 查询会返回 404。")
    d.bullet("查询结果的新旧程度取决于上次成功拉取时间，不是每次打开页面都重新向和风要数。")

    d.h1("2. 运行环境")
    d.table(
        ["项目", "实际要求"],
        [
            ["操作系统", "Windows 10 / 11，64 位。当前打包产物是 Windows 程序。"],
            ["数据库", "不用单独安装。程序内置 SQLite（sql.js），数据写在本地文件。"],
            ["网络", "需要能访问和风天气控制台给出的专属 API Host。"],
            ["端口", "默认管理页 17880，查询 API 17881。被占用时要改端口。"],
            ["浏览器", "用来打开地区管理页，以及从其他电脑访问管理页。"],
            ["和风账号", "需要自己的 API Host 和 API Key。没有这两项时，搜索城市会失败。"],
        ],
        [3.2, 13.0],
    )
    d.p(
        "程序本身不要求安装 Node.js。只有从源码运行或重新打包时，才需要 Node.js 和项目依赖。"
        "日常使用直接运行打包后的 exe 即可。"
    )

    d.h1("3. 拿到程序后如何启动")
    d.h2("3.1 打包目录里有什么")
    d.p("执行打包后，release 目录里会有这些文件：")
    d.table(
        ["文件", "用途", "说明"],
        [
            ["WeatherDesktop Setup 1.0.0.exe", "安装包", "可选择安装目录。安装后再从开始菜单或安装目录启动。"],
            ["WeatherDesktop 1.0.0.exe", "便携版", "可直接拷到其他电脑运行，不必先安装。"],
            ["win-unpacked\\WeatherDesktop.exe", "已解压目录", "整个文件夹一起拷贝后运行其中的 exe。"],
        ],
        [6.2, 2.6, 7.4],
    )
    d.p(
        "本机对比过：直接运行 win-unpacked 里的 exe，窗口出现大约 1.5 秒；"
        "便携版大约 6.7 秒。便携版每次启动都要先解压，所以会慢一截。"
        "服务器上如果更在意启动速度，优先用安装包，或拷贝整个 win-unpacked 目录。"
        "只拷一个便携 exe 也能用，只是每次启动更慢。"
    )

    d.h2("3.2 启动后看到什么")
    d.numbered(1, "双击 exe。窗口标题为「天气桌面服务」。服务还没就绪时，窗口里会先显示「正在启动天气桌面服务…」。")
    d.numbered(2, "就绪后进入「概览」。右上角能看到当前管理页地址和 API 地址。默认分别是 http://127.0.0.1:17880/ 和 http://127.0.0.1:17881/。")
    d.numbered(3, "任务栏托盘会出现程序图标。关掉窗口不会退出程序，服务继续跑。")
    d.numbered(4, "要彻底退出，在托盘图标上右键，选「退出」。")
    d.image("desktop-dashboard.png", "图 1  桌面窗口「概览」。可看运行状态、四类 cron，并手动刷新。")
    d.p("托盘右键菜单有三项：")
    d.bullet("打开管理页（浏览器）：用系统浏览器打开地区管理。")
    d.bullet("打开管理窗口：重新打开桌面窗口。")
    d.bullet("退出：停止服务并结束进程。")
    d.p("双击托盘图标也会打开管理窗口。程序同时只允许运行一份。再次启动时，不会再开一套服务，而是把已有窗口唤出来。")

    d.h2("3.3 关闭窗口和退出不是一回事")
    d.p(
        "点窗口右上角关闭，只是把窗口收起来，定时拉取和两个端口都还在。"
        "如果误以为已经退出，再开一次 exe，程序会提示已有实例并打开原窗口。"
        "服务器上如果要停服务，必须走托盘「退出」，或结束 WeatherDesktop 进程。"
    )

    d.h1("4. 桌面窗口和浏览器的分工")
    d.p("同一套服务，两个入口看到的菜单不一样。这是按使用方式拆开的，不是权限系统。")
    d.table(
        ["入口", "怎么打开", "能看到的页面"],
        [
            ["桌面窗口", "启动 exe，或托盘「打开管理窗口」", "概览、系统设置、拉取日志、API调用方法"],
            ["浏览器", "打开管理页地址，默认 http://127.0.0.1:17880/", "只有地区管理"],
        ],
        [3.0, 6.6, 6.6],
    )
    d.p(
        "和风 API Host、API Key、监听地址、cron、开机自启，都在桌面窗口的「系统设置」里改。"
        "添加城市、按行刷新、删除地区，在浏览器的地区管理页做。"
        "浏览器地址栏直接打开管理页时，左侧不会出现概览、系统设置这些菜单。"
    )
    d.image("locations-overview.png", "图 2  浏览器打开管理页后，只显示地区管理。当前列表中的城市是徐州，weatherCode 为 101190801。")

    d.h1("5. 配置和风天气")
    d.p(
        "第一次使用必须先配和风。没配之前，地区管理页搜城市会失败。"
        "配置入口在桌面窗口：系统设置 → 和风天气一行右侧的「配置方法」。"
    )
    d.image("desktop-settings.png", "图 3  系统设置。API Host、API Key 已遮盖。监听地址默认是 127.0.0.1。")

    d.h2("5.1 申请 API Host 和 API Key")
    d.numbered(1, "打开和风天气注册页，用邮箱注册。已有账号则直接登录控制台 https://console.qweather.com/ 。")
    d.image("qweather-step1.png", "图 4  和风天气注册页。", width=14.8)
    d.numbered(2, "登录后打开左侧「设置」，复制专属 API Host。它的形状类似 xxxxxx.xx.qweatherapi.com。不要填公共地址 api.qweather.com。")
    d.image("qweather-step2.png", "图 5  控制台「设置」中的 API Host。图中地址已遮盖。", width=14.8)
    d.numbered(3, "打开「项目管理」。没有项目就点「创建项目」，填写名称后保存。已有项目则直接点项目名称进入。")
    d.image("qweather-step3.png", "图 6  项目管理。可创建项目，或进入已有项目。", width=14.8)
    d.numbered(4, "进入项目后点「创建凭据」，身份认证方式选 API KEY，填写凭据名称，保持启用全部 API，保存后复制生成的 API Key。")
    d.image("qweather-step4.png", "图 7  创建凭据时选择 API KEY。", width=14.8)
    d.numbered(5, "回到本程序「系统设置」，分别填入 API Host 和 API Key，点「保存设置」。")
    d.p(
        "保存成功后，浏览器地区管理页才能搜索城市。"
        "API Key 在设置页是明文显示的，旁边有人能直接看到。截图、远程协助、把电脑借给别人之前，先确认这一页没有露出来。"
    )

    d.h2("5.2 设置页其他项")
    d.table(
        ["设置项", "默认值", "说明"],
        [
            ["管理 Host / 管理端口", "127.0.0.1 / 17880", "管理页监听地址。只本机使用时保持默认。"],
            ["API Host / API 端口", "127.0.0.1 / 17881", "查询接口监听地址。这里的 API Host 是本程序监听地址，不是和风的 API Host。"],
            ["实时天气 / 每日预报 / 空气质量 / 天气预警 cron", "0 8,12,18 * * *", "每天 8:00、12:00、18:00 各拉一次。四类可分开改。"],
            ["预报天数", "7", "每日预报拉取天数，范围 1 到 10。"],
            ["开机自启", "关", "打开后，当前 Windows 用户登录时自动启动。"],
        ],
        [5.4, 4.2, 6.6],
    )
    d.p(
        "cron 输入框下面会显示是否合法，以及下一次执行时间的说明。"
        "填错格式时不能保存。改完监听地址或端口后，需要让服务重新监听；概览页有「快速重启」。"
    )
    d.p(
        "「清空数据」会删掉地区、天气缓存和拉取日志，系统设置会保留。"
        "点下去会再确认一次。清完后，接口就查不到原来的城市，需要重新添加。"
    )
    d.p(
        "实际操作里出现过：刚打开「系统设置」时输入框是空的。"
        "这时先按 F5 刷新窗口，已保存的值会重新填上。不要在空白状态下直接点保存，以免把已有配置覆盖掉。"
    )

    d.h1("6. 添加和管理地区", bookmark="add_city")
    d.h2("6.1 打开地区管理")
    d.p(
        "在本机可用浏览器打开管理页。软件默认地址是 http://127.0.0.1:17880/ 。"
        "当前服务器上管理页在 17881，外网打开 http://222.187.101.140:8884/ ，内网打开 http://192.168.1.88:17881/ 。"
        "也可以在托盘选「打开管理页（浏览器）」。"
        "标题「地区管理」右侧有「使用文档」，点开会弹出图文步骤。"
        "弹窗里的配图还是较早界面，表格列比现在少。添加步骤本身没变，列表字段以当前页面为准。"
    )
    d.image("usage-doc.png", "图 8  地区管理页的「使用文档」弹窗。弹窗配图是旧界面，当前列表已增加 weatherCode 和天气预警列。")

    d.h2("6.2 搜索并添加")
    d.numbered(1, "在「添加地区」输入城市名，例如 北京。")
    d.image("add-location-input.png", "图 9  输入城市名后，点击「搜索」，也可以在输入框按回车。")
    d.numbered(2, "搜索结果以下拉列出，格式为 名称（省-市）。同名或下级区县会一起出现，需要自己点对那一条。")
    d.image("add-location-dropdown.png", "图 10  搜索「北京」后的下拉结果。第一项是 北京（北京市-北京）。")
    d.numbered(3, "点击目标城市后，该城市进入「已监控地区」。程序会马上拉取这个城市的实时天气、每日预报、空气质量和天气预警。")
    d.numbered(4, "列表里的 weatherCode 就是搜索结果中的城市 ID。后面查接口用这个值，不用表格第一列的内部 ID。")
    d.p("如果这个城市已经在列表里，再次添加会提示「已存在该地区」，不会重复插入。")
    d.image("locations-table.png", "图 11  向右滚动后的列表。能看到 weatherCode、四类最近获取时间，以及全部 / 实时 / 预报 / 空气 / 预警 / 删除。")

    d.h2("6.3 手动刷新和删除")
    d.p("每一行右侧按钮的作用：")
    d.bullet("全部：这个城市的四类数据都重新拉一次。")
    d.bullet("实时 / 预报 / 空气 / 预警：只拉对应那一类。")
    d.bullet("删除：从监控列表去掉该城市。删掉后，再用这个 weatherCode 查询会 404。")
    d.p(
        "桌面窗口「概览」里也可以按类型刷新全部已监控城市，或点「立即刷新全部天气」。"
        "刷新结果会写进拉取日志。失败时日志结果为「失败」，信息里常见 fetch failed，需要检查网络、API Host、API Key 是否有效。"
    )

    d.h1("7. 定时拉取和日志")
    d.p(
        "四类数据默认都是每天 8 点、12 点、18 点拉取。"
        "程序启动后会按当前 cron 注册任务。到点后对所有已监控地区逐个请求和风，再写入本地库。"
    )
    d.p(
        "拉取日志只保留最近 7 天。启动时、写入新日志时、打开日志页时，以及每天 00:20，都会清掉过期记录。"
        "日志页可以手动点「刷新日志」。"
    )
    d.image("desktop-logs.png", "图 12  拉取日志。能看到成功和失败记录。列表里仍可能出现已删除城市的旧日志，直到超过 7 天被清掉。")
    d.p(
        "图 12 里 2026-12-21 徐州有三条失败，信息是 fetch failed，耗时一万毫秒左右，属于请求超时或网络失败。"
        "同一天稍后、以及 12-22 的记录是成功的。查问题时先看日志时间和信息，再决定是重拉还是检查配置。"
    )

    d.h1("8. 放到其他电脑或服务器")
    d.h2("8.1 默认只能本机访问")
    d.p(
        "管理 Host 和 API Host 默认都是 127.0.0.1。"
        "这时只有程序所在机器能打开页面和接口。"
        "把便携版放到 192.168.1.88 这类服务器后，其他电脑访问 http://192.168.1.88:17880/ 会失败。"
        "这不是页面坏了，是服务没有监听局域网网卡。"
    )

    d.h2("8.2 需要局域网访问时怎么改")
    d.numbered(1, "在服务器上打开桌面窗口，进入「系统设置」。")
    d.numbered(2, "把「管理 Host」和「API Host」改成 0.0.0.0。端口可继续用 17880 和 17881，只要没被占用。")
    d.numbered(3, "保存设置。页面会提示：绑定 0.0.0.0 将对外网卡开放免鉴权接口，请确认网络安全。")
    d.numbered(4, "如有必要，点概览页「快速重启」，或退出后重新启动程序。")
    d.numbered(5, "在服务器本机，桌面窗口仍通过 127.0.0.1 打开。局域网其他电脑用服务器 IP 访问，例如 http://192.168.1.88:17880/ 和 http://192.168.1.88:17881/api/health 。")
    d.p(
        "曾经出现过：Host 改成 0.0.0.0 后，桌面窗口自己去打开 http://0.0.0.0:17880/，窗口打不开。"
        "当前版本已改成：监听可以是 0.0.0.0，桌面窗口仍走 127.0.0.1。"
        "如果用的是更早拷出去的旧 exe，需要换成现在这份。"
    )
    d.p(
        "Windows 防火墙可能拦截入站 17880、17881。本机浏览器能开、其他电脑不能开时，先查防火墙和安全软件，再查 Host 是否已经是 0.0.0.0。"
        "这两个接口都没有鉴权。绑到 0.0.0.0 或映射到公网端口后，知道地址的人都能查已监控城市的天气，也能打开地区管理页。"
        "管理页虽然在浏览器里不显示系统设置，但地区的添加和删除仍然能做。只应在可信网络里这样开。"
    )

    d.h2("8.3 服务器上建议的放置方式")
    d.bullet("需要开机后有人登录才运行：可打开「开机自启」。它跟的是当前 Windows 用户登录，不是无人值守的系统服务。")
    d.bullet("服务器如果经常没人登录桌面，托盘程序可能起不来。这是桌面程序，不是 Windows 服务。")
    d.bullet("数据不在 exe 旁边，而在当前用户目录：%APPDATA%\\weather-desktop\\data\\weather.db。换电脑或换用户，看到的是另一份库。")
    d.bullet("升级程序时先退出旧进程，再替换 exe。数据库文件不要一起删，否则地区和缓存都没了。")

    d.h1("9. 对外查询接口", bookmark="api_docs")
    d.p(
        "查询走 API 端口。软件默认是 http://127.0.0.1:17881 。"
        "当前服务器上接口在 17880，外网用 http://222.187.101.140:8883/ ，内网用 http://192.168.1.88:17880/ 。"
        "全部是 GET，不鉴权。对外查询接口允许浏览器跨域，响应头包含 Access-Control-Allow-Origin: *。"
        "数据只从本地库读取。某个城市某一类还没成功拉取过时，对应 data 为 null。"
        "找不到地区时返回 HTTP 404，正文类似 {\"ok\":false,\"message\":\"未找到地区\"}。"
        "对外对接时，一般直接用 GetWeather；若只要某一类数据，再按下面的路径自行拼接。"
    )
    d.image("desktop-apidocs.png", "图 13  桌面窗口「API调用方法」。页面上的当前 API 地址会跟着实际监听端口变化。")

    d.h2("9.1 用哪个编号查")
    d.p(
        "地区管理列表里同时有「ID」和「weatherCode」。"
        "ID 是本系统内部编号，例如徐州这一行是 5。"
        "weatherCode 是和风城市 ID，徐州是 101190801。"
        "现在查询天气统一用 weatherCode。旧写法 locationId=1 已经不再作为查询参数。"
    )
    d.p(
        "/api/weather/now、/daily、/air、/warning 也可以用 lat 和 lon 定位，坐标会四舍五入到小数点后 2 位。"
        "GetWeather 只接受 weatherCode。"
        "无论哪种参数，这个城市都必须已经在本机监控列表里。拿一个没添加过的代码来查，本地会 404。"
        "例如本机当前只监控了徐州时，查 101100501 会失败，即使这个代码在和风那边是有效城市。"
    )

    d.h2("9.2 接口一览")
    d.table(
        ["方法与路径", "作用", "示例"],
        [
            ["GET /api/health", "健康检查", "/api/health"],
            ["GET /api/locations", "已监控地区列表", "/api/locations"],
            ["GET /api/weather/now", "实时天气，和风原文", "/api/weather/now?weatherCode=101190801"],
            ["GET /api/weather/daily", "每日预报，和风原文", "/api/weather/daily?weatherCode=101190801"],
            ["GET /api/weather/air", "空气质量，和风原文", "/api/weather/air?weatherCode=101190801"],
            ["GET /api/weather/warning", "天气预警，和风原文", "/api/weather/warning?weatherCode=101190801"],
            ["GET /api/weather/GetWeather", "给旧页面用的汇总结果", "/api/weather/GetWeather?weatherCode=101190801"],
        ],
        [5.2, 4.4, 6.6],
    )

    d.h2("9.3 GetWeather 怎么读", bookmark="getweather")
    d.p(
        "这个接口是为了迁就原来的前端调用方式，字段形状和 /api/weather/now 这类原文接口不一样。"
        "返回值是 { data: [ ... ] }，调用方读 data[0]。"
        "其中 now、daily、AirNow、warning 都是字符串，内容才是 JSON，必须先 JSON.parse，不能直接当对象用。"
    )
    d.image("getweather-json.png", "图 14  本机查询徐州 101190801 的实际返回。now、daily、AirNow、warning 都是带转义的字符串。当天无预警，warning 为 \"[]\"。", width=15.6)
    d.p("解析后的字段：")
    d.table(
        ["字段", "解析后类型", "实际内容"],
        [
            ["weatherCode", "string", "城市 ID，与列表中的 weatherCode 相同"],
            ["CityName / cityName", "string", "城市名称，两个字段目前同值"],
            ["province", "string", "省份，例如 江苏省"],
            ["now", "object", "temp、text、icon。温度为整数字符串"],
            ["daily", "array", "逐日预报，元素含 tempMax、tempMin、textDay、iconDay"],
            ["AirNow", "object", "category，例如 轻度污染。优先取国标 AQI 的类别"],
            ["warning", "array", "元素含 typeName、level、text。无预警或尚未拉取时为 []"],
        ],
        [4.2, 3.0, 9.0],
    )
    d.p("前端可按下面方式取值：")
    d.code(
        "fetch('http://127.0.0.1:17881/api/weather/GetWeather?weatherCode=101190801')\n"
        "  .then(function (res) { return res.json(); })\n"
        "  .then(function (json) {\n"
        "    var row = json.data[0];\n"
        "    var now = JSON.parse(row.now);\n"
        "    var daily = JSON.parse(row.daily);\n"
        "    var air = JSON.parse(row.AirNow);\n"
        "    var warning = JSON.parse(row.warning);\n"
        "    // now.temp / now.text / now.icon\n"
        "    // daily[0].tempMax / daily[0].textDay\n"
        "    // air.category\n"
        "    // warning[0] && warning[0].typeName / warning[0].level / warning[0].text\n"
        "  });"
    )
    d.p(
        "预警来自和风 /weatheralert/v1/current/{lat}/{lon}。"
        "写入 GetWeather 时，已取消的预警会被丢掉。"
        "level 会尽量转成中文颜色名，例如 blue 转为 蓝色，yellow 转为 黄色，orange 转为 橙色，red 转为 红色。"
        "调用方如果直接读 warning[0].typeName，要先判断数组是否为空。"
    )

    d.h2("9.4 跨域")
    d.p(
        "页面和接口不在同一个地址时，浏览器会做跨域检查。"
        "实际对接里出现过：前端页面在一个外网地址，去请求另一台机器上的 GetWeather，控制台报跨域失败。"
        "当前版本已给对外查询接口加上 CORS，允许任意来源的 GET、HEAD、OPTIONS。"
        "如果线上仍报跨域，先确认服务器上跑的是带这次修改的程序，再看请求的是不是 17881 这类 API 端口，而不是 17880 管理页端口。"
    )

    d.h1("10. 实际遇到过的问题")
    d.table(
        ["现象", "原因", "处理"],
        [
            [
                "服务器 IP 打不开管理页",
                "默认只监听 127.0.0.1",
                "把管理 Host、API Host 改成 0.0.0.0 后保存并重启监听。同时检查防火墙。",
            ],
            [
                "改成 0.0.0.0 后桌面窗口打不开",
                "旧版本窗口跟着去打开了 http://0.0.0.0:端口",
                "换用当前版本。现在桌面窗口固定走 127.0.0.1，局域网仍用服务器 IP。",
            ],
            [
                "外网页调用 GetWeather 报跨域",
                "浏览器拦截了不同源请求",
                "使用已加 CORS 的版本，并确认请求的是 API 端口。",
            ],
            [
                "GetWeather 有返回，页面却取不到温度",
                "now、daily、AirNow、warning 是 JSON 字符串",
                "先 JSON.parse，再读 temp、text、category、warning[0]。",
            ],
            [
                "按 locationId 或内部 ID 查询失败",
                "查询参数已改为 weatherCode",
                "用地区列表中的 weatherCode，例如 101190801。",
            ],
            [
                "某个城市代码返回 404",
                "该城市还没加进本机监控列表",
                "先在地区管理里搜索并添加，等首次拉取完成后再查。",
            ],
            [
                "搜索城市失败",
                "还没保存和风 API Host / API Key，或 Host 填成了公共地址",
                "到桌面窗口系统设置里按配置方法重新填写并保存。",
            ],
            [
                "系统设置打开后是空白",
                "窗口内容尚未把已保存值填回表单",
                "按 F5 刷新后再看。空白时不要直接保存。",
            ],
            [
                "重复添加同一城市",
                "列表里已经有这条记录",
                "页面会提示「已存在该地区」，不用再加。",
            ],
            [
                "日志里出现 fetch failed",
                "当时请求和风失败或超时",
                "看时间和信息，检查网络与凭据后手动刷新。失败记录会留在 7 天日志里。",
            ],
            [
                "便携版启动慢",
                "每次运行都要先解压",
                "改用安装包，或运行 win-unpacked 目录中的 exe。",
            ],
            [
                "关了窗口，端口还在",
                "关闭窗口只是隐藏，托盘还在",
                "要停服务，用托盘「退出」。",
            ],
            [
                "warning 一直是 []",
                "当地当前没有预警，或预警还没拉成功",
                "先看列表里「天气预警」时间和日志。无预警时返回 [] 是正常结果。",
            ],
        ],
        [4.0, 5.4, 6.8],
    )

    d.h1("11. 数据文件和日常维护")
    d.bullet("打包程序的数据目录：%APPDATA%\\weather-desktop\\data\\weather.db。")
    d.bullet("源码方式只启动本地服务时，数据在项目下的 data-dev\\data\\weather.db。")
    d.bullet("备份时先退出程序，再复制 weather.db。")
    d.bullet("日志不用手工删，超过 7 天会自动去掉。")
    d.bullet("更换和风 Key 后，到系统设置里改完保存即可，已添加的城市不用重加。")
    d.bullet("长期不用某城市时，在地区管理里删除，避免继续占用拉取次数。")
    d.p(
        "和风账号有调用额度。监控城市越多、cron 越密，消耗越大。"
        "默认一天四类各 3 次。如果只是给页面展示，这个频率通常够用；没有必要改成每分钟拉取。"
    )

    d.h1("12. 建议的首次使用顺序")
    d.numbered(1, "在目标 Windows 电脑上运行安装包，或启动便携版 / win-unpacked 中的 exe。")
    d.numbered(2, "确认托盘图标出现，桌面窗口能打开「概览」。")
    d.numbered(3, "按第 5 节申请并保存和风 API Host、API Key。")
    d.numbered(4, "如需其他电脑访问，再把两个 Host 改成 0.0.0.0，并放行端口。")
    d.numbered(5, "用浏览器打开管理页，按第 6 节添加城市，确认列表里出现 weatherCode 和四类获取时间。")
    d.numbered(6, "打开桌面窗口「拉取日志」，确认首次拉取成功。")
    d.numbered(7, "用浏览器或调用方请求 /api/weather/GetWeather?weatherCode=城市ID，按第 9.3 节解析。")
    d.numbered(8, "把 API Key 从聊天记录、截图和共享文档里拿掉。")

    d.h1("13. 附录：健康检查和失败返回")
    d.p("确认服务是否起来，可先访问：")
    d.code("http://127.0.0.1:17881/api/health")
    d.p("正常时返回：")
    d.code('{"ok":true,"role":"api"}')
    d.p("地区不存在时，天气接口返回 HTTP 404：")
    d.code('{"ok":false,"message":"未找到地区"}')
    d.p(
        "管理页端口 17880 只提供页面和后台管理接口。"
        "给业务系统取天气时，应请求 17881，不要把页面地址当成查询接口。"
    )

    end = d.doc.add_paragraph()
    set_paragraph_spacing(end, before=16, after=4, line=20)
    run = end.add_run("文档结束。若界面按钮名称或返回字段与本文不一致，以当前运行中的程序为准。")
    set_run_font(run, size=10, color=GRAY)

    d.save()


if __name__ == "__main__":
    build()
