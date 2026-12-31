# Poker Ledger · 德州记分板

A scoreboard for home Texas Hold'em nights. Track everyone's buy-ins during the game, enter final chips at the end, and it tells you each player's net result and how much the banker pays each person.

**Try it: https://daniel2-ux.github.io/poker-ledger/** (no sign-up, no install; add it to your tablet's home screen)

![Settlement screen](docs/settle.png)

## What it does

- **Buy-ins**: entered as money, and each player can open with a different amount. **Top up** adds any amount, **Return** hands chips back to the banker. Every entry is listed.
- **Settlement**: enter each player's final amount and get their net result and what the banker pays out.
- **Rake and loss**: when the final amounts are below the total bought in, the gap is shown as rake; when above, as a house loss.
- **Bomb pot timer**: set an interval (say 20 or 30 minutes) and a notice tells you when the next hand is a bomb pot; restart the timer after the hand.
- **Tournament**: a blind clock with a built-in schedule (about 2, 3 or 4 hours), level-up notices, breaks, an optional big blind ante, rebuys in the first 4 levels, finishing places and a prize split.
- **Early leavers**: record what someone takes when they leave, so it is already filled in at the end.
- **Dealer**: a dealer who only deals sits at 0 buy-ins and still gets paid for the tips they collect.
- **History**: every game is kept, with a running leaderboard. Saved games can be edited.
- **Settings**: usual buy-in amount, bomb pot interval and the currency symbol (¥ $ € £ or your own).
- **Share**: copy the settlement as text for your group chat.
- **中文 / English**: switch with one tap.

Data stays in your browser (`localStorage`). Nothing is uploaded. Export/import a backup from Settings.

| During the game | History |
| --- | --- |
| ![Game screen](docs/play.png) | ![History screen](docs/history.png) |

## How the maths works

The banker collects the money for every buy-in up front, so at the end:

- net = final amount − total bought in
- banker pays = final amount

## 中文说明

朋友局德州扑克记分板：牌局中记录每个人的买入（直接填金额，开局可以各不相同，中途可以补任意金额），结束时填最终金额，自动算出每个人的净利润和 Banker 应转的金额。支持锦标赛模式（自动涨盲、淘汰名次、分奖金）、炸弹彩池定时提醒、提前离场、只发牌的 Dealer（0 手）、历史记录与累计输赢榜、修改已保存的记录、复制结算文字、中英文切换。数据只保存在本机浏览器，不上传。

直接打开 https://daniel2-ux.github.io/poker-ledger/ 即可使用，可以添加到平板桌面。

## Run it yourself

```sh
npm install
npm run dev      # local development
npm run build    # static files in dist/, host them anywhere
```

Built with React, Vite, [Motion](https://motion.dev) and components from [React Bits](https://reactbits.dev).

## License

[MIT](LICENSE)
