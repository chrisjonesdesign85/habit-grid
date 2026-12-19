# HABIT // GRID — Threat Model

**Version:** 1.0  
**Application baseline:** v4.0 RC1  
**Methodology:** STRIDE  
**Assessment status:** Preliminary

## 1. Application Overview

HABIT // GRID is a local-first productivity application distributed as a standalone HTML file with no external runtime dependencies. It provides habit tracking, task management, journaling, productivity analytics, encrypted workspace storage and optional file synchronization.

## 2. Security Objectives

- Protect sensitive workspace information at rest.
- Prevent unauthorized workspace access.
- Detect unauthorized modification of authenticated ciphertext.
- Preserve data during synchronization conflicts and storage failures.
- Prevent untrusted content from executing as JavaScript.
- Provide secure workspace recovery.
- Maintain reproducible application builds.

## 3. Threat Actors

- Unauthorized individuals with access to stored workspace files.
- Individuals with temporary physical access to a device.
- Malicious producers of imported data files.
- Attackers capable of modifying distributed application files.
- Malicious browser extensions or compromised host environments.

## 4. Trust Boundaries

- User input and application processing.
- Imported files and application state.
- Unlocked workspace and persistent storage.
- Local workspace and synchronized files.
- Application source and distributed HTML build.
- Browser environment and host operating system.

## 5. Security Requirements

| ID | Requirement |
|---|---|
| SEC-001 | Sensitive workspace data must be encrypted at rest. |
| SEC-002 | Invalid authentication credentials must not unlock the workspace. |
| SEC-003 | Authenticated ciphertext modifications must be detected. |
| SEC-004 | Encryption nonces must not be reused with the same key. |
| SEC-005 | Encryption keys must not be intentionally persisted in plaintext. |
| SEC-006 | Untrusted content must not execute as JavaScript. |
| SEC-007 | Imported data must undergo structural validation. |
| SEC-008 | Synchronization conflicts must not silently overwrite data. |
| SEC-009 | Workspace locking must preserve pending changes or report failure. |
| SEC-010 | Recovery keys must be generated using cryptographically secure randomness. |
| SEC-011 | Production builds must contain no external runtime dependencies. |
| SEC-012 | Sensitive information must not be unnecessarily logged. |
| SEC-013 | Malformed inputs must be handled safely. |
| SEC-014 | Passphrase changes must preserve authorized access to existing data. |
| SEC-015 | Security remediation must undergo regression testing. |

## 6. Security Limitations

The application cannot guarantee confidentiality against a compromised operating system, malicious privileged browser extensions, keyloggers or unauthorized access to an already unlocked workspace.

JavaScript does not provide guaranteed secure memory erasure.

Encryption alone does not prevent deletion, rollback or replacement of stored data.

## 7. Assessment Status

All threats and requirements identified in this document require verification through source code review, controlled testing or architectural analysis.

Passing functional regression tests does not establish the absence of security vulnerabilities.