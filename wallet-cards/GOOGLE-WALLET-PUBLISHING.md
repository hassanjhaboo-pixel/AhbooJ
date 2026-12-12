# Google Wallet: request for publishing access

Everything needed to get the Wallet Cards issuer account out of Demo Mode, so any customer
(not only test accounts) can save a loyalty pass. Nothing here has been submitted. No keys or
IDs are included; fill the bracketed parts in yourself.

Google's requirements below were checked on 12 December 2026. Google's own pages disagree on
one point (screenshots), so read the console's form before you submit.

---

## 1. What Google requires before the button appears

**Demo Mode.** A new issuer account starts in Demo Mode. In Demo Mode, passes can only be saved
by accounts with the Admin or Developer role on the issuer account, or by accounts added as test
users in the console, and every pass title starts with "[TEST ONLY]". Publishing access removes
that label and lets any Google Wallet user save a pass.
([Loyalty: requesting publishing access](https://developers.google.com/wallet/retail/loyalty-cards/test-and-go-live/request-publishing-access))

**Prerequisites** (same page, and the
[getting-started version](https://developers.google.com/wallet/retail/loyalty-cards/getting-started/request-publishing-access)):
1. A completed **Business Profile** in the Google Pay & Wallet Console (left menu). Google uses it
   to check the issuer is a real business, organization or individual, and completing it includes
   setting up or choosing a **payments profile**.
2. At least one **Passes Class** on the issuer account, plus a Passes Object that uses it.
3. **Screenshots of the pass.** The loyalty pages still list these. The generic pass page now says
   screenshots "are no longer a requirement to raise a request for production access"
   ([Generic pass: requesting publishing access](https://developers.google.com/wallet/generic/test-and-go-live/request-publishing-access)).
   Have them ready anyway.

**Where the request is made.** In the Google Pay & Wallet Console, open **Google Wallet API**.
Once the prerequisites are met, a **Request publishing access** button appears in the box labelled
**Get publishing access** (generic pass page above). The Google Wallet team then tests the
integration and either approves it or sends back a list of issues to fix
([loyalty page](https://developers.google.com/wallet/retail/loyalty-cards/test-and-go-live/request-publishing-access)).

**What the review checks.** Google's loyalty launch checklist covers button tests, "Add to Google
Wallet" link tests and brand guideline tests
([Launch checklist](https://developers.google.com/wallet/retail/loyalty-cards/android/testing-go-live),
[Pre-launch testing](https://developers.google.com/wallet/retail/loyalty-cards/test-and-go-live/prelaunch-testing)).

**The button rules** ([Brand guidelines](https://developers.google.com/wallet/retail/loyalty-cards/resources/brand-guidelines),
[generic version](https://developers.google.com/wallet/generic/resources/brand-guidelines)):
- Use Google's own button files (SVG, PNG or Android XML), including their translated versions.
  Do not draw your own button or change its font, colour, corner radius or padding.
- At least 48 dp tall, no smaller than other buttons on the page, with 8 dp of clear space all round.
- Keep the aspect ratio when resizing.

**The logo rules** (same brand guidelines and the
[Loyalty template](https://developers.google.com/wallet/retail/loyalty-cards/resources/template)):
- PNG, square, at least 660 × 660 px. Google masks it into a circle, so keep a margin.
- `issuerName` and `programName` are required. Keep each to about 20 characters, because apps
  may cut them off after that.

**Class review.** Classes are sent as `UNDER_REVIEW`; the platform sets them to `APPROVED` and
they can be used straight away. Keep sending `UNDER_REVIEW` when updating an approved class.
([ReviewStatus](https://developers.google.com/wallet/reference/rest/v1/ReviewStatus),
[loyaltyclass resource](https://developers.google.com/wallet/reference/rest/v1/loyaltyclass),
[Updating classes and objects](https://developers.google.com/wallet/retail/loyalty-cards/use-cases/updates))

**One issuer account for many shops.** Google's docs describe a platform that keeps pass classes
for many merchants under one issuer ID, and call it an aggregator
([Collection identifiers](https://developers.google.com/wallet/smart-tap/introduction/collection-identifiers)).
They also describe the alternative of one issuer account per merchant
([Issuer account configuration](https://developers.google.com/wallet/smart-tap/introduction/issuer-configuration)).
Wallet Cards uses one account, with one class per shop. Say so plainly in the request, because
each pass shows the shop's name and logo, not yours.

---

## 2. How Wallet Cards issues and updates passes (checked against the code)

These facts are what the text in section 3 is based on. Source: `src/lib/gwallet.ts`.

- **Pass type:** loyalty (`loyaltyClass` and `loyaltyObject`), country `TT`.
- **One class per shop:** ID `<issuer ID>.biz-<shop ID>`. `issuerName` is the shop's name,
  `programName` is "<shop name> rewards". The logo is a 660 × 660 px PNG with the shop's logo
  centred on its card colour, plus the shop's background colour.
- **One object per customer:** ID `<issuer ID>.card-<customer ID>`. It shows:
  - stamps as "3 of 10";
  - the customer's name;
  - a QR code holding the same short scan code as their web card;
  - text rows for the next reward, the full-card reward, their level and their perks;
  - links to their web card and to the shop's WhatsApp.

  One person, all their devices.
- **Issuing:** the customer taps "Add to Google Wallet" on their own card page. The server
  creates or updates the class and object through the REST API, then sends them to a signed
  "save to wallet" link (`pay.google.com/gp/v/save/...`) whose `origins` is the site's address.
- **Updating:** after every stamp, reward, undo or perk change at the counter, the object is
  replaced through the REST API. When the owner edits the card design, the class and each of
  that shop's saved objects are updated the same way. Customers never have to save the pass again.
- **No payment data, no sign-in.** The pass holds a name, a stamp count and a scan code.

---

## 3. Text to paste

Use this wherever the console asks you to describe the integration, or in a reply to the review team.

> **Business and product**
>
> [Brand name] runs Wallet Cards, a digital loyalty card service for small service businesses in
> Trinidad and Tobago: nail and hair salons, barbers, lash and skin studios, cafes and car
> detailers. Each business signs up with us. Its customers join from a link or QR code in the
> shop, get a stamp card on their phone, and staff stamp it at the counter by scanning the card's
> QR code. Customers can add that card to Google Wallet.
>
> **Issuer setup**
>
> We issue all passes from one issuer account as a platform for the businesses we serve. Each
> business has its own loyalty class (ID `<issuer ID>.biz-<business ID>`), with the business's own
> name as `issuerName`, "<business name> rewards" as `programName`, its logo (660 × 660 PNG) and its
> card colour. Each customer has one loyalty object (ID `<issuer ID>.card-<customer ID>`) linked
> to their business's class, set to one user on all their devices. Country: TT.
>
> **What the pass shows**
>
> - The customer's name.
> - Their stamp balance (for example "3 of 10").
> - A QR code with their short scan code. Staff scan it at the counter, and it only allows
>   stamping, not access to the customer's account.
> - Text rows for the next reward, the full-card reward, their level and any current perks, such
>   as a birthday treat or an offer with a real end date.
> - Links to the customer's web card and to the business's WhatsApp.
>
> No payment information is stored on or linked from the pass.
>
> **How passes are issued**
>
> The customer opens their own card page on our site and taps the official "Add to Google
> Wallet" button. Our server creates or updates the class and object with the Google Wallet REST
> API, then opens a signed save link (JWT, type `savetowallet`) with our site as its origin.
> Customers only see the button for their own card; the card link itself is a long secret token.
>
> **How passes are updated**
>
> After every stamp, reward, undo or perk change, our server updates the customer's loyalty object
> through the REST API, so the pass always matches their card. When a business changes its card
> design, we update its class and that business's saved objects. Customers never have to re-save.
>
> **Testing done** [keep this paragraph only once you have actually done these tests]
>
> We have saved, updated and re-opened test passes in Demo Mode on Android, including stamping,
> redeeming a reward and undoing a stamp, and changing the card design. Screenshots are attached.
>
> **Contact**
>
> [Your name], [your role], [your email]. Website: [the site's address].

---

## 4. Screenshots to take (in Demo Mode, on a test account)

Use Demo Nail Studio or a real shop that agrees, with a logo uploaded. Take each one on an Android phone.

1. The customer's card page with the official "Add to Google Wallet" button visible.
2. Google's save screen after tapping it.
3. The saved pass in Google Wallet (front: logo, shop name, stamps, QR code).
4. The pass details (the text rows and the two links).
5. The same pass after a stamp at the counter, showing the new count.

The passes will say "[TEST ONLY]" at this stage; that is expected.

---

## 5. What you still have to do yourself

1. **Replace the button first.** The card page's "Add to Google Wallet" button is drawn by us
   (`.wallet-btn` in `src/app/c/[token]/page.tsx`). Google's rules forbid that, and the review
   tests the button. It must be swapped for Google's official artwork before you request access.
   (Claude can make this change on request.)
2. **Business Profile:** finish it in the Google Pay & Wallet Console, including the payments
   profile, under the business name you want Google to see.
3. **Turn the integration on in Vercel:** check that `GOOGLE_WALLET_ISSUER_ID` and `GOOGLE_WALLET_KEY`
   are set, the service account is invited as a Developer under **Users** in the Wallet console,
   and the site has been redeployed. The button only shows when both settings are filled in.
4. **Test users:** add your own Google account (and anyone helping) as a test user in the console.
5. **Make a real pass:** save at least one pass from a shop's card page, so the issuer has a
   class and an object. Then stamp it and check the pass updates.
6. **Take the five screenshots** in section 4.
7. **Long names:** shop names over about 15 characters make `programName` ("<name> rewards")
   longer than Google's suggested 20, and apps may cut it off. That is allowed, but check it looks
   fine on the screenshots.
8. **Submit:** open **Google Wallet API** in the console, press **Request publishing access** in
   the "Get publishing access" box, and paste section 3 wherever it asks for a description.
9. **After approval,** "[TEST ONLY]" disappears and any customer can save a pass. Nothing in the
   app needs to change.
