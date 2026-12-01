[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![make.fun rank](https://make.fun/badge/best-survival-game-20261130-2200/zhongkeliu002/makefun-survival-game-v2/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![make.fun reward](https://make.fun/badge/best-survival-game-20261130-2200/zhongkeliu002/makefun-survival-game-v2/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Polar Night — Aurora Station Survival

You are Dr. Linnea Frost, alone at Aurora Station, 78°N. A storm cut the supply line
and the next helicopter comes at dawn on day 4. Survive three polar days: gather ice,
fuel, scrap and ration crates from the snowfield, keep your warmth and hunger up, build
a heater, a snow windbreak and a rescue beacon — and stay clear of the polar bear that
hunts under the aurora.

## How to play

- **Move:** WASD / arrow keys, or click anywhere to walk there.
- **Gather:** stand next to a node and press **E** (ice, fuel drums, scrap piles, ration crates). Press **E** next to a burned-out heater while carrying fuel to refuel it.
- **Eat:** **F** eats one ration (+38 hunger).
- **Build:** **1** heater (4 scrap + 2 fuel), **2** snow windbreak (5 ice + 2 scrap), **3** rescue beacon (4 scrap + 3 fuel).
- **Pause:** **P** or Esc. **Mute:** **M**. **Start / restart:** Space or click.

## Surviving

- **Warmth** drains in the cold, faster at night and far faster in a blizzard. Stand near a lit heater, a windbreak, or the station hut to warm up. A heater burns 1 fuel every 26 seconds — feed it or it goes dark.
- **Hunger** drains steadily; at zero, your health drains. Eat rations from the crates.
- **Polar bear:** it only hunts after dark. It stalks you from the edge of the snowfield and swipes if it gets close. A lit heater's glow drives it off — build one before nightfall.
- **Blizzards** roll in without warning: visibility closes in and warmth drains fast. A windbreak shelters you.
- **Rescue:** survive until dawn on day 4 and the helicopter finds you. Building the beacon and gathering more raises your score.

## Running it

```sh
node serve.ts
```

Then open http://localhost:8080. Static files only — no build step, no network requests.

## License

MIT — see [LICENSE](LICENSE).
