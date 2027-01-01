# Part One legal requirements

26 Dec 2026 · Success

Part One needs three things settled before it takes a real order: a signed founders' agreement, a legal way to hold buyers' money, and seller and buyer terms checked by a Nigerian lawyer. These are research notes, not legal advice.

> **For coding agents:** nothing here is a build instruction on its own. It explains why live payments are blocked (see "Payments" in [version-1-updates.md](version-1-updates.md)) and what the Terms, Privacy Policy, checkout notice and account deletion must cover. Ask Success before building anything that depends on an unresolved item below.

## What to do, in order

- [ ] Sign a short founders' agreement
- [ ] Pick a business structure and start CAC registration
- [ ] Open a Paystack account (possible before registration, with limits)
- [ ] Ask Paystack in writing whether it can hold a brand's share until the buyer confirms receipt
- [ ] Book one session with a Nigerian lawyer to answer the questions at the end
- [ ] Get the Terms, Privacy Policy and Seller Agreement reviewed
- [ ] Take the first real order

## Founders' agreement

The 50-50 split is agreed verbally but not written down. Sign this before more code is written and before another developer joins. It should cover:

- **Ownership:** 50-50, and what each person is responsible for
- **Vesting:** shares are earned over time, so nobody leaves early with half
- **Code and brand:** the company owns the code, name, logo and domain, whoever made them
- **Deadlock:** how a decision is made when two equal owners disagree
- **Leaving:** what happens to shares, code and accounts
- **Money:** who pays for what, and who can move money

A hired developer needs a separate contract that gives the company ownership of their work.

## Registering the business

A private limited company fits two equal owners better than a business name, because it is separate from its owners and can hold shares, the code and the brand.

| | Business name | Private limited company |
|---|---|---|
| Separate from the owners | No | Yes |
| CAC registration fee | ₦20,000 | ₦10,000 per ₦1 million of share capital |
| Other government costs | Name reservation | ₦1,000 name reservation, ₦200 service charge, stamp duty (about 0.75% of share capital) |
| Paystack needs | Certificate, BN number, Form CAC BN 1, proof of address | Certificate, RC number, Memorandum and Articles, TIN, status report, director details, proof of address |

Fees are from Docufy's 2026 guide, which cites CAC's May 2025 fee schedule. Other sites quote different figures, so check the CAC portal before paying. Paystack's list is on its Nigeria compliance page.

## Paystack before registration

Part One can accept online payments before CAC registration. Paystack offers a Starter Business account for unregistered businesses, with these limits:

- ₦8 million in total payments, then payments pause until the account is upgraded
- No Transfers, so the platform cannot send payouts to brands through Paystack
- One person's details: ID, BVN and personal bank account must all match the same person

That person carries the account in their own name, so the founders' agreement should say the money belongs to Part One.

## Holding buyers' money

This is the biggest legal risk. The plan is to hold each payment until the buyer confirms receipt, but the Central Bank's 2020 licence rules say only Mobile Money Operators may hold customer funds. Those rules are written for payment companies. A lawyer must say how they apply to a marketplace.

| Option | Who holds the money | Buyer protection | Main concern |
|---|---|---|---|
| Paystack splits the payment and holds the brand's share until release | Paystack | Strong | Paystack must confirm it allows this, and for a Starter account |
| Paystack splits the payment and pays the brand on its normal schedule | Nobody for long | Weaker, relies on refunds | Brands are paid before delivery is confirmed |
| Buyers transfer to a Part One account and it pays brands by hand | Part One | Strong | Highest legal risk without advice |

The first option is the target. A developer guide describes it, but Paystack's public subaccount page does not list a way to switch it on. Ask Paystack support directly.

**Until that is answered, do not collect buyers' money into anyone's everyday account.**

## Buyers: returns and refunds

A blanket "no refunds" rule is not safe. Under the consumer protection act (FCCPA), buyers can return defective or unsafe goods for a full refund, and unfair terms may not be enforceable. The Terms should state how to report a problem, who pays for the return, and when the refund arrives.

## Brands: seller agreement

Every brand accepts this at sign-up. It should cover:

- 10% commission on the price the buyer pays, delivery included (rate still being considered)
- Referral discounts are the brand's choice, up to 10%, and commission is charged on the discounted price
- The brand delivers, sets its delivery areas, and is responsible for lost or late orders
- When the brand gets paid
- Goods are original. Counterfeits are removed, and repeat offenders are banned
- Buyer phone numbers and addresses are used only for delivery
- Permission for Part One to show the brand's name, logo and photos

Real brand names should not appear on the public site until each brand agrees.

## Personal data

Part One will store names, emails, phone numbers and addresses, so the Nigeria Data Protection Act applies. The 2025 directive lists e-commerce among the sectors that may need to register with the Data Protection Commission.

| People's data handled in six months | Registration fee |
|---|---|
| 200 to 1,000 | ₦10,000 |
| 1,000 to 5,000 | ₦100,000 |
| Over 5,000 | ₦250,000 |

Two points need a lawyer: traders with fewer than 15 employees may be exempt, and public social media app developers are placed in the ₦250,000 class.

Before launch, Part One needs a privacy policy, clear notice at checkout that the brand receives delivery details, and a way to delete an account.

## Tax

A new small company will probably owe no company income tax and may not need to charge VAT, but it still has to register and file. Under the 2025 tax acts, a law firm summary gives these limits:

- Company income tax at 0%: turnover of ₦50 million or less (some sources say ₦100 million)
- VAT exemption: turnover of ₦100 million or less
- Both: fixed assets no higher than ₦250 million
- Still required: tax registration, records and a yearly return

An accountant should confirm whether turnover means Part One's commission or the full value of orders. It changes how soon the limits are reached.

## Questions for the lawyer

1. Can Part One hold buyers' money until delivery is confirmed, and does it need a licence or a partner to do so?
2. Can it trade under a Starter Paystack account while CAC registration is in progress?
3. Who is responsible to the buyer if an item is fake, faulty or never arrives: the brand, Part One or both?
4. Must it register with the Data Protection Commission, and in which class?
5. Should the Part One name and logo be registered as a trademark now?

## Decisions the founders still need to make

- [ ] Business name or limited company
- [ ] Whose name the first Paystack account is in
- [ ] Final commission rate
- [ ] When an order counts as received if the buyer never confirms
- [ ] Who pays for return delivery
