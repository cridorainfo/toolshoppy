# ToolShoppy Print 1.4.0 — printer assignments

Released 29 November 2026.

## Behaviour

Settings now has B&W, colour and optional dedicated duplex printer assignments. One-sided jobs follow their colour mode. Both-sides jobs use the dedicated duplex printer, with its own paper, tray and scaling settings. Leaving duplex unassigned preserves previous behaviour. The same printer may be selected in all three roles.

The dedicated duplex printer has an explicit colour-capability choice. With a monochrome duplex printer, colour duplex is unavailable rather than silently printed in monochrome or routed elsewhere. B&W and colour offer-both-sides controls still apply. Wi-Fi and online customer options use the same routing rules. Changing settings does not change a paid order's recorded price.

The duplex test button creates two pages labelled FRONT and BACK. Test mode sends nothing to a driver. Install Windows printer drivers first and verify physical output before accepting customers.

## Verification

- 35 app tests passed, including the four colour/sides routing combinations, shared printer assignments, legacy routing, paper/tray/scaling, copies, short/long-edge duplex, disabled duplex and monochrome safeguards.
- 12 relay/client/integration tests passed. The integration test verifies that monochrome, colour-capable and unassigned duplex settings propagate to online customers.
- Browser tested the separate controls, a single printer assigned to all roles, persistence after reload and the duplex test button in test mode.
- Tests used temporary data and mocked or simulated printing. Real shop data was untouched. This computer has no physical printer available, so actual paper output remains an operator check.

Installer and website metadata are updated to 1.4.0. The application retains local settings and files during installation; a missing duplex assignment defaults to the previous B&W/colour routes.

Installer SHA-256: 38e43ca5e4b1f626460749f2d614d1ff6915b5d9a953e715c36aaa5e58cd3399

Final installer installed and started in a fresh temporary folder; saving the new routing settings and customer duplex availability were verified against the bundled runtime. All 19 website/SEO checks passed with no audit errors.
