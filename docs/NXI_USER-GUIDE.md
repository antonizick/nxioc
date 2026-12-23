# NXI: NXIOC Extractor user guide

A walkthrough for analysts. The [README](../README.md) has the short version, the live-vs-link-out table and the limitations.

## 1. The three panes
1. **Memo (left).** Paste anything. Nothing is sent anywhere and your text is never rewritten. Above 256 KiB of text the memo stops wrapping lines and scrolls sideways, which keeps a multi-megabyte paste from freezing the page (ADR-0021).
2. **Extracted IOCs (middle).** IPs, Networks (CIDR), Domains and Hashes, with counts, de-duplicated, in order of first appearance. Groups longer than 500 rows show a "Show N more" button; Copy all always copies the full list. Private and reserved addresses carry a marker. Each row starts with a checkbox that selects it for the block message; selected rows get a tick, an accent bar on the left and a tinted fill. Above the list sits the two-line **preamble pane** (see "Block message" below).
3. **Buttons (right).** **Raw** and **Defanged** (one is always active) and **Copy all**, which copies the visible list in the current mode, one IOC per line. The line under the list announces counts and copy results.

Header: the **Live lookups** toggle, the **Auto-research** toggle with its progress count, optional **custom link** button, **Sounds** and **Theme**. A one-line notice says what leaves the page in the current mode and which services are contacted.

### Auto-research (background lookups)
With **Auto-research** ticked (a filled box with ✓; the default), the app looks up the listed IPs, CIDRs and domains in the background after you paste, so a click usually opens a card that is already complete (ADR-0024, spec §4.13).
- **Order and pace.** About 1 s after the list stops changing, it starts with the first IP, then the CIDRs, then the domains, then rows you added from cards. One IOC at a time, with a 5 s pause after each one finishes (a domain includes its resolved IP). The count beside the button (`3/14`) shows how many listed IOCs are done; it disappears when all are.
- **Clicks go first.** Clicking an IOC that has not been reached yet looks it up next, as without Auto-research; it is then not looked up again. An IOC that is already done opens instantly with no new request.
- **Not researched:** hashes (they load when clicked) and private/reserved values (never looked up).
- **Stopping.** Untick it (nothing new starts; an IOC already being looked up finishes), empty the memo, or turn **Live lookups** off (everything stops at once). While Live lookups is off the Auto-research button is dashed and greyed out and keeps its own setting.
- **Rate limit.** If Shodan InternetDB answers "too many requests", auto-research pauses for the rest of the page session and the count reads "paused: Shodan rate limit". Clicks still work; reload later to start again.
- **Your choice is remembered** in this browser (`localStorage` key `nxi.auto`). To forget it, click the button back, or clear the site's storage (DevTools → Application → Local storage → remove `nxi.auto`).
- **Changing the defaults.** Open `src/app.js` and edit the settings block at the top: `AUTO_RESEARCH_DEFAULT = true` (or `false` to start unticked in a browser that has no remembered choice) and `AUTO_RESEARCH_DELAY_MS = 5000` (the pause in milliseconds; values below 1000 become 1000). Reload the page.

### CIDR blocks (Networks group)
An address followed by a prefix length, such as `203.0.113.0/24` or `2001:db8::/32`, is listed as one **CIDR** under **Networks (CIDR)**, between IPs and Domains (ADR-0022, spec §4.12). Defanged text works (`203[.]0[.]113[.]0/24`). Not CIDRs: a slash after a URL host (`hxxp://203.0.113.45/24` gives the IP `203.0.113.45`), a length that is too long or has a leading zero (`/33`, `/024`), and dates (`10/12/2024`). Two spellings of the same network count once (`203.0.113.45/24` and `203.0.113.0/24`; the first one written is shown).
- **Size.** Hover a CIDR row to see its size, for example "/24 · 256 addresses" or "/32 · 2^96 addresses" for IPv6.
- **broad marker.** Ranges wider than /16 (IPv4) or /32 (IPv6), such as `172.64.0.0/13` (524,288 addresses), carry a dashed grey **broad** marker. It is a reminder of how much a block would cover, not a verdict, and nothing is ticked for you.
- **Defanged** brackets the address part and keeps the length: `203.0.113[.]0/24`.
- Private and reserved ranges (for example `10.0.0.0/8`, documentation ranges, `0.0.0.0/0`) carry the private/reserved marker and are never looked up.

### Custom header link (optional)
Open `src/app.js` and set the two constants at the top: `CUSTOM_LINK_LABEL` (at least 2 characters) and `CUSTOM_LINK_URL` (an absolute `http` or `https` URL). A button with that label then appears left of "Live lookups" and opens the URL in a new tab. Either value missing or invalid hides the button (ADR-0018). The button sends nothing from the page.

### Block message
Use it to send a ready-made block request for the malicious IOCs in a mixed list (ADR-0019).
1. Tick the IOCs to block (click the checkbox, or focus the row and press **Space**). A tick means "selected", nothing more: the app never marks an IOC as malicious.
2. Hover the preamble pane, or Tab to it, to preview the message in a popup: the preamble line, then one IOC per line. The popup shows at most 20 IOCs plus "… and N more"; the copy is always complete.
3. Click the pane, or press **Enter** or **Space** on it, to copy the message. The status line says "Copied block message (N IOCs, mode)". With nothing ticked, it copies nothing and says so.

The message lists IOCs in **list order** (IPs, then CIDR blocks, then domains, then hashes, as shown), not the order you ticked them, and follows **Raw / Defanged**. Line 1 is `PREAMBLE` without its trailing space. Editing the memo keeps the ticks of IOCs that are still extracted and drops the others; rows revealed by "Show N more" come up ticked. Ticks are kept in memory only (never stored, never sent) and a reload clears them. **Copy all** is different: it copies the *whole* list, ticked or not.

**Changing the preamble.** Open `src/app.js` and edit `const PREAMBLE = 'SOC please block: ';` at the top (next to the custom-link settings), then reload. An empty string gives a message of IOC lines only, and the pane shows "(no preamble set)". There is no in-page editor on purpose.

### IOCs added from a card
Some cards list more indicators than the one you clicked: **Hostnames** on an IP card (and in the resolved IP's Exposure on a domain card), the **A records** a domain resolves to, and the **CIDR** row of every Network section. Those rows have an **Add** button (ADR-0020, ADR-0022):
- On a **CIDR** row, Add puts **every range the row shows** into the Networks (CIDR) group: the main value and any other source's alternative shown in brackets (on the example.com card, RDAP's `172.64.0.0/13` and RIPEstat's `172.66.144.0/20`). Remove the ones you do not want with ✕. Their marker says which card and source they came from, for example "Added from the 8.8.8.8 card (CIDR, RDAP)".
- **Add** (one new value) or **Add N** (several) puts every valid IP or domain in that row into Extracted IOCs; values already in the list are skipped, and the status line says, for example, "Added 2 IOCs from 8.8.8.8 (1 already listed)". When everything is listed the button reads **Added**. The card stays open. Values that are not valid IPs or domains are shown on the card but never added.
- Added rows sit **after the extracted rows** of their group (the heading says "Domains (3, 1 added)") with a **violet** value, fill and left bar and an **added** marker; hover the marker for "Added from the 8.8.8.8 card (Hostnames)". A ticked added row shows both the blue selected bar and the violet bar.
- They behave like every other row: click or Enter copies and opens their card, the checkbox or Space ticks them, Raw/Defanged, Copy all and the block message include them in list order. A private address added from an A record gets the private/reserved marker and is never looked up.
- Remove one with its **✕** or by focusing it and pressing **Delete** (or Backspace). If you later paste a value that was added, it becomes an ordinary extracted row. Emptying the memo clears all added rows; so does a reload. They are never stored.

### Research buttons on each row
Every row ends, at the far right, with the research buttons its card has: **VT** (VirusTotal), **IPinfo** and **AbuseIPDB** for an IP, **VT** and **AbuseIPDB** for a domain, **VT** for a hash, and for a range whichever pages exist (IPinfo for IPv4 /8, /16 and /24; AbuseIPDB for IPv4 /24 to /31 and a few IPv6 prefixes). They line up in one column, each site in its own slot. A click opens the page in a new tab and does nothing else: it does not copy the value, open or close a card, or tick the row. Middle-click and Ctrl/⌘-click work as for any link. The links always use the raw value, also in Defanged mode, and nothing is fetched by this page. The coloured stripe is the site's brand colour; the label is what tells them apart. The buttons are not Tab stops: with the keyboard, press Enter on the row and use the same buttons in the card's footer (ADR-0026, spec §4.15).

### Keyboard
| Where | Key | Does |
|---|---|---|
| IOC row | Enter | Copies the value and opens the card |
| IOC row | Space | Ticks or unticks the row (the checkboxes are not Tab stops) |
| Added IOC row | Delete / Backspace | Removes the added row; focus moves to the next row |
| Preamble pane | Enter / Space | Copies the block message |
| Preamble pane | Esc | Hides the preview popup |
| Card | Esc | Closes the card and returns focus to the row |

## 2. Opening a card
Left-click an IOC row, or focus it with Tab and press Enter. Both also copy the IOC's value (in the mode shown) to the clipboard; the status line says "Copied <value>". Clicking the checkbox only selects the row: it does not copy or open a card. The card opens beside the pointer (beside the row for keyboard use), stays inside the window, and takes keyboard focus. It closes with Esc, the ✕ button, a click anywhere outside it, a second click on the same row, or scrolling. Clicking **Raw / Defanged / Copy all**, a header toggle, a row checkbox, an added row's ✕, a row's research button or the preamble pane does *not* close it, so you can switch display mode and watch the card header follow (ADR-0017). Tab cycles inside the card; closing returns focus to the row.

## 3. Card anatomy
Top to bottom:
1. **Header.** The IOC value in monospace (it follows Raw / Defanged), a type chip (IPv4, IPv6, Domain, MD5, SHA-1, SHA-256), a *Private/reserved* chip where it applies, a **Copy** button and ✕.
2. **Indicators strip.** A coloured bar with a level word and the reasons, for example "tor · self-signed · 3 ports". See section 4.
3. **Sections**, filled in one at a time as answers arrive:
   - IP: **Location** (flag and country, plus city and region only when ipinfo answers), **Network** (ASN, organisation, CIDR, allocation, RIR), **Exposure** (ports, hostnames, CPEs, tags, CVE count). The Hostnames row has an **Add** button (see "IOCs added from a card").
   - Domain: **Domain** (A, MX, NS records, registrar, created and expiry dates, age, status), then **Resolves to** (its A records, with an **Add** button), the first public IP address with its own Location, Network and Exposure.
   - Hash: **Hash** (known-file status from CIRCL).
   - CIDR: **Location** (country only) and **Network** (holder, ASN, range, CIDR, RIR, allocation) for the range, from RDAP and RIPEstat. No Exposure (Shodan InternetDB and ipinfo answer per address, so they are not asked), and the Indicators strip stays gray ("No signals").
   Where two sources disagree, both values are shown with their source; they are never merged. Small footnotes name the source of each section. Very long answers are shortened for display: a value to 200 characters (ending in …), a list to its first 50 values or 600 characters with the rest under "N more" (up to 500, then "(N more not shown)"), and the Indicators strip to 6 tags plus "+N more tags" (ADR-0021).
4. **Reputation block.** The neutral text "Reputation checks live on VirusTotal". There is no score or verdict because a keyless lookup of one is impossible. A CIDR card says "No reputation page for ranges; open an address from the range instead", because VirusTotal has no page for a range.
5. **Launch buttons.** **VirusTotal** (every type except CIDR) and **IPinfo** (IPs, and IPv4 ranges of length /8, /16 or /24, which open ipinfo's range report) open the public page in a new tab (`rel="noopener noreferrer"`). They are the same whether live lookups are on or off, and the same as the row's own research buttons. **AbuseIPDB** (IPs, domains and IPv4 ranges /24 to /31, plus a few IPv6 prefixes) opens AbuseIPDB's check page and sits after the other two; AbuseIPDB may show a Cloudflare check first. Nothing is fetched from it and no score appears here. A range with none of these pages has no launch buttons; the card ends with the Reputation block.

## 4. What the states mean
| What you see | Meaning |
|---|---|
| Shimmering placeholder bars | **Skeleton:** the section's sources are still queued or in flight. |
| "unavailable from keyless source" | **Unavailable:** every source for that section failed, timed out, was rate-limited or was CORS-blocked. Normal for hashes (CIRCL blocks browsers) and for Exposure after Shodan's rate limit. |
| A short note such as "No exposure data" or "Not in CIRCL hashlookup" | **Empty:** the source answered and has nothing on this value. That is a valid answer, not a failure. |
| A row (city, region) simply absent | **Hidden:** ipinfo answered 401, 403 or 429, so its rows are dropped silently. |
| "Private/reserved address (…): no public data." | **Reserved:** private, loopback, link-local, documentation and similar ranges are never looked up. Launch buttons still work. |
| "Live lookups are off…" | **Live-off:** the header toggle is off, so the card made no request. Switching it off mid-load stops the queue. Turn it on and click again to look up. |
| Nothing missing but values differ between sources | Both are shown with their sources. |

Failures are silent by design: a missing section never blocks the rest of the card.

## 5. How the Indicators strip is computed
It is "indicators, not a verdict". It uses **only Shodan InternetDB data** for the IP (for a domain, its first resolved public IP), through a fixed rule (spec R12, ADR-0014):
- **Red:** any tag of `tor`, `vpn`, `proxy`, `malware`, `c2`, `compromised` or `doublepulsar`, or at least one known CVE.
- **Amber:** any other tag (for example `cdn`, `cloud`, `hosting`, `self-signed`, `starttls`), or 5 or more open ports.
- **Gray:** no signal, no data, or InternetDB has no record.
- The `pqc` tag (post-quantum TLS) is ignored: it is on most modern HTTPS hosts.
- **Hashes** are always gray; if CIRCL knows the file the note says "known file (CIRCL hashlookup)".
The reasons list red tags first, then other tags, CVE count and port count. Amber does not mean malicious: a CDN host such as `example.com`'s address is amber because it is shared infrastructure. Gray does not mean safe. Use VirusTotal for reputation.

## 6. Privacy switches
- **Auto-research off** to send nothing until you click: with it on, every listed IP, CIDR and domain is sent in the background, and every listed domain is resolved (which can tip off a domain's owner).
- **Live lookups off** for sensitive investigations: no request is made at all (including no DNS resolution). See the README's *Privacy and opsec*.
- Preferences (theme, sounds, live lookups, auto-research) are the only things stored, in `localStorage`.
- **Sounds** (off by default) play a soft hover and click blip after your first interaction; the audio context is created only on a user gesture.
- With `prefers-reduced-motion`, the background animation and card transitions are off.
