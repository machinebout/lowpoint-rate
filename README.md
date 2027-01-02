# Lowpoint Rate

What should you charge? Write your income goal, tax, costs, time off and how many of your hours are billable in a `rate` code block, and the plugin shows the hourly and day rate you need, the revenue and billable hours behind it, and what your current rate really takes home. Compare what if cases (bill more hours, take more weeks off, raise your goal) on one chart.

![Lowpoint Rate](images/screenshot.png)

## Quick start

Run the command **Lowpoint Rate: Insert a freelance rate calculator**, or write:

````
```rate
currency: USD
income: 80000
tax: 25%
cost | 59 monthly | Software
cost | 1500 | Laptop and equipment
weeks off: 6
hours per week: 40
billable: 60%
hours per day: 8
current rate: 65
scenario | Bill more hours | billable 70%
scenario | Two more weeks off | weeks off +2
```
````

## Block format

| Line | Meaning |
| --- | --- |
| `income: 80000` | Take home pay you want per year (required) |
| `tax: 25%` | Flat share of profit paid as tax (default 0) |
| `expenses: 9000` | Yearly business costs as one number (optional) |
| `cost \| 59 monthly \| name` | A cost line; `monthly` costs count x12, plain amounts are yearly |
| `weeks off: 6` | Weeks per year you do not work (default 6) |
| `hours per week: 40` | Hours you work in a working week (default 40) |
| `billable: 60%` | Share of those hours a client pays for (default 60%) |
| `hours per day: 8` | Used for the day rate (default 8) |
| `current rate: 65` | Optional: shows your take home at this rate and the hours you would need |
| `scenario \| name \| changes` | Comma separated: `billable 70%` sets, `billable +10%` adds points, `income 100000` sets, `income +20%` scales, `weeks off +2` adds |

Lines starting with `#` and text after ` #` are comments.

## How it calculates

Revenue needed = take home / (1 - tax) + costs. Billable hours = (52 - weeks off) x hours per week x billable share. Hourly rate = revenue needed / billable hours. Day rate = hourly rate x hours per day. Tax is a simple flat share of profit, so check your own tax rules.

## What lowers your rate

Under every block the plugin tries each change alone, with the same take home pay: billing 10 points more of your hours, taking 2 fewer weeks off, working 5 more hours a week, and dropping each cost line. Free: how low your best single change brings the hourly rate you need. Pro: which change it is, the full table, and the table in Copy as Markdown.

## Lowpoint Pro (optional, paid)

The calculator is free and complete. [Lowpoint Pro](https://machinebout.gumroad.com/l/lowpoint-pro-obsidian) (US$12, one time) shows **which change lowers your rate most** (the full What lowers your rate table) and adds two buttons under each block: **Copy as Markdown** (summary and case table, ready to paste into a pricing note or a proposal) and **Export CSV** (saves the case table next to your note for Excel or Google Sheets). The same key works in Lowpoint Cash Flow, Runway, Break Even, MRR and Hire, and includes 6 ready money notes. Without a key the buttons only explain Pro.

To turn Pro on, paste your key in Settings > Lowpoint Rate and press Verify.

## Privacy and network use

Everything is calculated in your vault. The plugin collects nothing, has no telemetry and needs no account. It makes exactly one kind of network request: when YOU press Verify for a Lowpoint Pro license key, the key and the product id are sent to Gumroad's license API (`https://api.gumroad.com/v2/licenses/verify`) to confirm the purchase. Nothing else is ever sent.

## Related

New: [Lowpoint Price](https://community.obsidian.md/plugins/lowpoint-price) (what a price increase or a discount does to profit), [Lowpoint Sales Goal](https://community.obsidian.md/plugins/lowpoint-sales-goal) (leads and deals needed for a revenue goal) and [Lowpoint Cash Cycle](https://community.obsidian.md/plugins/lowpoint-cash-cycle) (cash tied up in unpaid invoices and stock). The same Lowpoint Pro key works in all of them.

Other free Lowpoint plugins: [Lowpoint Cash Flow](https://community.obsidian.md/plugins/lowpoint-cash-flow) (13 week cash forecast), [Lowpoint Runway](https://community.obsidian.md/plugins/lowpoint-runway) (runway and burn rate), [Lowpoint Break Even](https://community.obsidian.md/plugins/lowpoint-break-even) (break even and pricing), [Lowpoint MRR](https://community.obsidian.md/plugins/lowpoint-mrr) (subscription revenue), [Lowpoint Hire](https://community.obsidian.md/plugins/lowpoint-hire) (hiring cost).

## License

MIT

## Support

This plugin is free and stays free. If it saves you time, you can leave a tip of any amount here: https://machinebout.gumroad.com/l/support-obsidian-plugins . A tip unlocks nothing; it helps pay for fixes and new features.
