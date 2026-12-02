《萌将守三国》V2.4 联网排行榜服务

线上接口：https://mengjiang-friend-rank-api.serenecharm3.chatgpt.site
健康入口：/health

排行榜：
- GET /api/leaderboard?mode=campaign：闯关总榜，按最高通关关卡、累计星级、军功排序。
- POST /api/progress：闯关胜利后自动更新设备玩家的总榜最佳成绩。
- GET /api/leaderboard?mode=daily&date=YYYY-MM-DD：获取指定日期每日挑战榜。
- POST /api/daily-score：每日挑战通关后自动更新当天个人最高分。

无需邀请码或手动报名。游戏在本机生成随机玩家识别码，并使用玩家填写的昵称展示。清除浏览器数据会生成新的玩家身份。该服务为公开读写排行榜，成绩由游戏客户端提交，当前不具备强反作弊校验。

数据库结构位于 drizzle/0000_leaderboards.sql，绑定名为 DB。服务端采用 Cloudflare Worker ESM 和 D1。
