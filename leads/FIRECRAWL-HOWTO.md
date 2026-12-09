# How this lead list was built, and how to do it again

The list in `nail-tech-leads.csv` came from two tools used one after the other, both through Composio, so you pay a few cents a run and need no API keys of your own.

## Step 1: Google Maps text search finds the shops

Google Maps finds anyone with a pin on the map, and gives you their review count, which is the easiest way to tell how established they are. I ran one query per area, for example `nail salon Arima Trinidad`, and asked only for the fields I needed: name, address, rating, number of reviews, website, phone and whether the business is still open. Asking for fewer fields keeps the call cheap. Each call returns up to 20 places and cost US$0.035. Eleven calls covered Port of Spain, Woodbrook and St James, San Juan and Barataria, Curepe and St Augustine, Tunapuna, Trincity and Arouca, Arima, Couva, Cunupia and Freeport, and Chaguanas twice.

Composio tool: `GOOGLE_MAPS_TEXT_SEARCH`, with `textQuery` and a `fieldMask` such as
`places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.websiteUri,places.nationalPhoneNumber,places.businessStatus`.

## Step 2: Firecrawl search finds the ones Maps misses

A lot of newer techs never set up a Maps pin and live on Instagram or TikTok. Firecrawl's search works like Google but hands back clean results: a title, the URL and the snippet. The snippet of an Instagram profile is usually the bio, which is where techs put their town, services and WhatsApp number. The trick is the `site:` filter:

```
site:instagram.com nail tech Chaguanas
site:instagram.com nails Arima Trinidad
site:tiktok.com nail tech Trinidad
```

Set `limit` to 15 and `country` to `tt`. Six searches cost US$0.019 in total. I never opened the Instagram pages themselves. The search snippets carried enough to qualify each lead, and you check the profile by hand before you message anyone.

Composio tool: `FIRECRAWL_SEARCH`.

## Step 3: Firecrawl scrape reads a brand's website

For shops with their own site, `FIRECRAWL_SCRAPE` turns the page into plain text (markdown). You can then read how they talk about themselves and see whether they already run a loyalty or referral scheme. I scraped four sites for US$0.003 in total. None of the four had a loyalty offer. One (Shelly's New Attitude) turned out to be a hair product brand, so it was dropped. Another (Miami Nail Bar) had a Shopify store still titled "My Store", which gives you an easy opening line.

Use `formats: ["markdown"]` and `onlyMainContent: true` to drop menus and footers.

## Step 4: tier and merge

`build.py` merges both sources, removes duplicates (a tech found in both places keeps the Maps row and gets the Instagram handle in its notes) and tiers by Google reviews:

| Tier | Rule | Count |
|---|---|---|
| 1 Established | 60 or more reviews | 19 |
| 2 Mid | 15 to 59 reviews | 45 |
| 3 Newbie | under 15 reviews, or found only on social | 120 |

Reviews are a proxy, not the truth. Cuties Nails has 18 reviews but trains students. Check the Instagram before deciding how to pitch.

## Total cost of this run

About US$0.41 (roughly TT$2.80): US$0.385 for Maps, US$0.019 for Firecrawl search and US$0.003 for scrapes.

## Running it for another trade or area

Swap the words in the queries (`lash tech Couva`, `barber San Fernando`), keep the same three steps, then add the rows to `raw/maps.tsv` or `raw/social.tsv` and run `python3 leads/build.py`.
