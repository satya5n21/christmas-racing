# Three Santas: multiplayer plan

Status: **parked**. Agreed in outline on 25 December 2026, not started. Single player comes first.

## The idea
Up to 3 Santas share one town. Whoever delivers the most gifts leads, then everyone races the avalanche home.

## A match
1. **Lobby.** One player creates a room and shares a link or code. Up to 3 join, each with their own car colour.
2. **Delivery battle, 3 minutes.** Everyone sees the same glowing houses. The first gift down a chimney claims the house. Ramming a rival knocks a gift loose.
3. **Avalanche race.** Everyone runs together. The player with the most gifts gets a small head start.
4. **Winner.** Gifts delivered plus bonus points for finishing position. Anyone buried gets no race bonus.

## Technology
- **WebSockets with a small Node room server.** Three.js keeps doing the drawing.
- Not WebRTC: some networks block it, and one player would have to act as referee.
- Run it on this computer and local Wi-Fi first. Put it online (for example on Cloudflare) once it is fun. That step needs a hosting account.

## Who decides what
| Each browser | The server |
| --- | --- |
| Its own car, about 20 position updates a second | Match timer and phases |
| Smoothing the other cars between updates | Which houses glow, and who claimed them |
| Effects, sound, camera | Elves, snowplows, avalanche position |

A cheater could fake their position. That is fine among friends, not for public rankings.

## Steps
1. Room server with create, join, leave and reconnect.
2. Split the shared rules (timer, houses, elves, snowplows) out of `src/main.js` and `src/actors.js` so server and solo mode use the same code. They currently use `Math.random`, so the server must own those choices.
3. Rival cars: reuse `buildCar`, add smoothing, name tags and map dots.
4. Delivery claims, ramming between players, live scoreboard.
5. Avalanche race with head start, finishing order and results screen.
6. Test with 3 browser windows, then 3 devices on Wi-Fi, including bad connections.
7. Put it online.

Already in our favour: the town and mountain are built from fixed seeds, so every player gets the same map.

## Rules to keep
- Solo mode stays as it is and still works offline from one file.

## Still to decide
- Can 2 players start without a third?
- Do the sunrise bar and "more night" bonus stay, or does the 3-minute timer replace them?
- What happens when a player drops out mid-match?
