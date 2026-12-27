# Table Cast

A home virtual tabletop: the TV shows the map, phones and tablets are the players, and the dungeon master runs it from their own device. All art and sound is made in code.

## Play
1. `npm ci`, then `npm start` (or double-click `Start Table Cast.cmd` on Windows).
2. On the TV or a computer, open the address it prints and choose **Start on this TV**.
3. Players scan the big QR code. One person scans the small one to be the dungeon master.

`PORT` (default 3700) sets the port and `TC_DATA` (default `./data`) the folder for saved games.

## Work on it
- `npm test` runs the room and rules checks. `/test` is the review page.
- [docs/ROADMAP.md](docs/ROADMAP.md): what is done and what is next. [docs/PROTOCOL.md](docs/PROTOCOL.md): how the parts fit together.

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
