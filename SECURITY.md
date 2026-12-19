# Security

Send Guard tells wallets, exchanges and pools whether an address can be paid. A wrong `pay` verdict could lead
someone to send money that fails or lands somewhere they didn't expect, so we treat wrong verdicts as security issues.

## Reporting

Please report privately first, through GitHub's "Report a vulnerability" button on this repository (the Security tab).
Include the address, the context you passed (network, height, funds, sender capabilities), the verdict you got, and
the verdict you expected with the ZIP text that decides it.

We'll reply within a week, fix confirmed problems in a patch release, and credit you in the changelog if you'd like.

## Scope

- Wrong verdicts, landing pools or receivers for any address and context.
- Addresses that decode here but are invalid under ZIP 316, 320 or the protocol spec, or the reverse.
- Crashes or hangs on any input string.

This library never touches keys, builds transactions or makes network requests. Problems in wallets or nodes that use
it belong with those projects.
