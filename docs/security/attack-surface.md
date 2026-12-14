# HABIT // GRID — Attack Surface Inventory

**Baseline:** v4.0 RC1  
**Reviewed revision:** d10b67bf9b518f5fa52c3806448d067166450e74  
**Status:** Preliminary

## External Inputs

| Entry point | Required security controls |
|---|---|
| Passphrase input | Authentication and limited credential retention |
| Recovery key import | Format validation and secure key handling |
| Workspace JSON import | Schema validation and input size limits |
| Linked synchronization file | Integrity verification and conflict handling |
| Journal text | Safe content rendering |
| Habit names and descriptions | Safe DOM rendering |
| Tasks and objectives | Input validation |
| Backup restoration | Validation before replacing workspace state |

## Sensitive Operations

- Workspace creation and authentication.
- Password-based key derivation.
- Workspace key wrapping and unwrapping.
- Encryption and decryption.
- Recovery key generation.
- Passphrase reset.
- Workspace locking.
- Journal autosave.
- Backup creation and restoration.
- Synchronization and conflict resolution.

## Trust Assumptions

The application depends on the integrity of the distributed HTML file, the browser's Web Crypto implementation and the host operating system.

Imported content and synchronized files must be treated as untrusted until validated.

## Assessment Requirements

Review all external inputs and sensitive operations against the security requirements established in threat-model.md.

Document confirmed weaknesses, remediation requirements and regression verification results.

Passing functional tests must not be interpreted as proof that a security control is sufficient.