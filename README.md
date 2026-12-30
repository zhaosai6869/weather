# 天气桌面服务

本地 Electron 托盘应用：定时拉取和风天气（实时 / 每日预报 / 空气质量 / 天气预警）写入 SQLite，提供 Layui 管理页与免鉴权查询 API。

## 功能

- Windows 托盘常驻、开机自启
- 管理页与对外 API **主机/端口各自可配**（默认 `127.0.0.1:17880` / `127.0.0.1:17881`）
- 浏览器管理页搜索添加 / 删除地区（GeoAPI）
- 四类数据独立 cron（默认每天 8/12/18 点），支持手动刷新
- 拉取日志只保留最近 7 天，过期记录自动删除
- 查询接口只读数据库，不直连和风
- 浏览器只显示「地区管理」；桌面窗口显示概览、系统设置、拉取日志、API调用方法

## 开发

国内网络建议设置 Electron 镜像后再安装：

```bash
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
npm install
npm run build

# 仅本地服务（浏览器打开管理页）
npm run dev:server

# Electron 桌面端
npm run dev
```

管理页：<http://127.0.0.1:17880/>

## 使用方式

| 入口 | 可见页面 |
|------|----------|
| 桌面窗口 | 概览、系统设置、拉取日志、API调用方法 |
| 浏览器打开管理页 | 仅地区管理 |

桌面端托盘可「打开管理页（浏览器）」或「打开管理窗口」。

## 配置和风

在**桌面窗口**「系统设置」的「和风天气」一行右侧点击「配置方法」，按弹窗步骤申请：

1. 注册或登录 [和风天气控制台](https://console.qweather.com/)
2. 在控制台「设置」复制专属 **API Host**
3. 在「项目管理」创建项目，进入项目后「创建凭据」，选择 **API KEY** 并复制 **API Key**
4. 回到系统设置填写后保存

保存后，浏览器地区管理页才能搜索城市。文档：<https://dev.qweather.com/docs/>

## 添加地区

浏览器打开管理页后，点击「地区管理」右侧的「使用文档」，会以弹窗展示图文说明。步骤如下：

1. 在输入框填写城市名，例如 `北京`。
2. 点击「搜索」，或在输入框按回车。
3. 下拉结果格式为 `名称（省-市）`，点击目标城市即可添加。
4. 城市出现在「已监控地区」后，系统会立即拉取该城市的实时天气、每日预报、空气质量和天气预警。列表中的 `weatherCode` 为搜索结果里的城市 ID，并显示各类数据的最近获取时间。之后仍可按行手动刷新，或删除该地区。若重复添加，会提示「已存在该地区」。

![步骤1：打开说明并输入城市名](admin/img/add-location-step1.png)

![步骤2：确认城市名后点击搜索](admin/img/add-location-step2.png)

![步骤3：在下拉中点击目标城市](admin/img/add-location-step3.png)

![步骤4：添加成功后出现在列表](admin/img/add-location-step4.png)

## 对外查询 API（默认端口 17881，免鉴权）

数据只从本地数据库读取。`/api/weather/now`、`/daily`、`/air`、`/warning`、`/api/weather/GetWeather` 可用 `weatherCode`（搜索到的城市 ID）定位；`now`、`daily`、`air`、`warning` 也可使用 `lat`+`lon`。找不到地区时返回 HTTP 404，`{ "ok": false, "message": "未找到地区" }`。未拉取过时 `data` 为 `null`。对外查询接口允许任意来源跨域访问，并放行预检中的请求头（包括 `Authorization`）。

桌面客户端「API调用方法」菜单与本节保持同步；修改对外接口时请一起更新。

### GET /api/health

| 字段 | 类型 | 说明 |
|------|------|------|
| ok | boolean | 成功为 true |
| role | string | 固定为 `api` |

### GET /api/locations

| 字段 | 类型 | 说明 |
|------|------|------|
| ok | boolean | 是否成功 |
| data | array | 已启用地区 |
| data[].id | number | 本系统地区 ID |
| data[].name | string | 地区名称 |
| data[].weatherCode | string | 城市 ID，查询天气时使用 |
| data[].lat / lon | number | 纬度 / 经度 |
| data[].adm1 / adm2 / country | string | 省 / 市 / 国家 |
| data[].remark | string | 备注 |

### GET /api/weather/now | /daily | /air | /warning

示例：`/api/weather/now?weatherCode=101190801`，也可 `?lat=39.92&lon=116.41`

| 字段 | 类型 | 说明 |
|------|------|------|
| ok | boolean | 是否成功 |
| location | object | `id`、`name`、`weatherCode`、`lat`、`lon`、`adm1`、`adm2`、`country` |
| fetchedAt | string\|null | 本地入库时间 |
| data | object\|null | 和风原文 |

`now.data` 主要字段：`metadata`、`validTime`、`condition`、`temperature`、`feelsLike`、`humidity`、`wind`、`windGust`、`precipitation`、`pressure`、`visibility`、`dewPoint`、`cloudCover`、`uvIndex`。

`daily.data` 主要字段：`metadata`、`days[]`（`forecastStartTime`、`forecastEndTime`、`temperatureMax/Min/Avg`、`uvIndexMax`、`astro`、`daytime`、`nighttime`）。

`air.data` 主要字段：`metadata`、`indexes[]`、`pollutants[]`、`stations[]`。

`warning.data` 主要字段：`metadata`（含 `zeroResult`）、`alerts[]`（`eventType.name`、`color.code`、`headline`、`description`、`instruction` 等）。

### GET /api/weather/GetWeather

示例：`/api/weather/GetWeather?weatherCode=101190801`

`weatherCode` 为搜索添加时的城市 ID，与地区管理列表中的 weatherCode 一致。

返回 `{ data: [ ... ] }`，调用方读取 `data[0]`。`now`、`daily`、`AirNow`、`warning` 为 JSON 字符串。

| 字段 | 类型 | 说明 |
|------|------|------|
| data[].weatherCode | string | 城市 ID |
| data[].CityName / cityName | string | 城市名称 |
| data[].province | string | 省份 |
| data[].now | string | 实时天气，含 `temp`、`text`、`icon` |
| data[].daily | string | 逐日预报，元素含 `tempMax`、`tempMin`、`textDay`、`iconDay` |
| data[].AirNow | string | 空气质量，含 `category` |
| data[].warning | string | 预警列表。解析后为数组，元素含 `typeName`、`level`、`text`；无预警或未拉取时为 `[]` |

## 打包

```bash
npm run pack
```

产物在 `release/`。

## 说明

- 数据目录：Electron 使用系统 `userData`；`dev:server` 使用项目下 `data-dev/`
- 对外免鉴权，默认只绑定本机；改为 `0.0.0.0` 时管理页会提示风险。桌面窗口仍通过 `127.0.0.1` 打开，局域网用服务器 IP 访问
- 数据库使用 `sql.js`（SQLite WASM，无需本机 C++ 编译工具）
- 拉取日志保留 7 天：启动、写入新日志、查询日志以及每天 00:20 都会清理过期记录
