# Hive — organisational primitive proposal

Hive is the organisational layer in the Alvearium architecture. Genesis identifies and attests gateways; Genome carries constitutional policies; Hive relates members, roles, organisational parentage, affiliations and cooperation. Hive must not replace identity, governance, memory or execution authority.

This chain-agnostic proposal preserves the original Hive.bnb documents and their architectural intent: recursive organisations, constitutions, roles, memory and cooperation. Its BNB, Solidity, NFT and decentralised treasury directions remain optional adapter proposals. No chain, wallet, token, treasury, contract, or consensus system is required by this schema.

## Provenance and reuse boundary

Reviewed upstream at [`DerekWiner/hive.bnb` commit `66d3a8652ecad49f90fc5664962f1a8111ed309d`](https://github.com/DerekWiner/hive.bnb/tree/66d3a8652ecad49f90fc5664962f1a8111ed309d). Upstream repository metadata identifies custom “Open Source Without Malice” terms and GitHub reports `NOASSERTION`. This proposal links to those documents and does not copy their text or code. Reuse rights for upstream artifacts need dedicated rights review.

The Hive.bnb whitepaper and manifesto contain proposed governance and chain-specific directions. This repository treats only demonstrably tested source as implemented; the experimental schema and validator here are a new Alvearium data model, not the Hive.bnb implementation.

## Experimental data model

`organisation-v0.1-experimental.schema.json` describes a Hive identifier, a Genesis or external identity reference, Genome commitments, members, roles, relationship edges, optional adapters and source provenance. It does not make signature, authority or policy claims. `organisation.mjs` checks data shape and acyclicity of parent-organisation and execution-dependency edges. Reciprocal cooperation remains representable. It is not a cryptographic verifier.

`adapters` are optional labels for external implementations. `proposed`, `experimental` and `implemented` describe adapter maturity, not a compliance or quality certification. Chain-specific identifiers must live in their adapter namespace.

## Module boundaries

- Genesis: cryptographic gateway identity and lineage evidence.
- Genome: signed policy and amendment material.
- Hive: organisation, roles and relationships.
- Commons: scoped memory/context storage and receipts.
- Waggle/Legatus: coordination transitions and interaction adapters.
- Execution authority: separate, bounded capability decisions.
- Nectar: future optional value/economic adapter.
- Chronosphere and REA: optional causal and evidence references.

No organisational affiliation changes Genesis lineage or grants authority. Canonical Hive proposals are not an operational network or deployed contract.
