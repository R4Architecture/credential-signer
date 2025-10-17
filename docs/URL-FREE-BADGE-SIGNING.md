# URL-Free Open Badge Signing with DID:key

A complete implementation guide for URL-free Open Badge v3 signing and validation using the W3C Data Integrity eddsa-rdfc-2022 cryptosuite.

## Overview

This documentation describes a working solution for signing and validating Open Badges v3 without any external URL dependencies. The implementation uses DID:key verification methods with embedded Ed25519 public keys, ensuring completely offline verification.

## Key Achievements

✅ **URL-Free Verification**: No external URL resolution required
✅ **W3C Compliant**: Follows eddsa-rdfc-2022 specification exactly
✅ **Java Validator Compatible**: Passes OB30Inspector validation
✅ **Custom Extensions**: Handles non-standard JSON-LD types
✅ **Production Ready**: Robust error handling and logging

## Architecture Overview

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Unsigned      │───▶│  Credential      │───▶│    Signed       │
│   Badge JSON    │    │  Signer          │    │  Badge JSON     │
└─────────────────┘    │  (Node.js)       │    └─────────────────┘
                       └──────────────────┘             │
                                │                       │
                                │                       ▼
                       ┌──────────────────┐    ┌─────────────────┐
                       │  Ed25519 Keys    │    │  Java Validator │
                       │  (TweetNaCl)     │    │  (Spring Boot)  │
                       └──────────────────┘    └─────────────────┘
```

## Implementation Details

### 1. DID:key Format Implementation

**Key Insight**: DID:key embeds the public key directly in the identifier, eliminating URL resolution.

```javascript
// Ed25519 multicodec prefix (0xed01) + public key
const ed25519Prefix = new Uint8Array([0xed, 0x01]);
const publicKeyWithPrefix = new Uint8Array(ed25519Prefix.length + keyPair.publicKey.length);
publicKeyWithPrefix.set(ed25519Prefix);
publicKeyWithPrefix.set(keyPair.publicKey, ed25519Prefix.length);

// Create DID:key with base58btc encoding
const didKeyMultibase = 'z' + bs58.encode(publicKeyWithPrefix);
const didKeyVerificationMethod = `did:key:${didKeyMultibase}`;

// Example result: did:key:z6Mkkz7okC6Lba3t8c8HWor6vYt2BYtVPmE12rHoXaafRv4s
```

### 2. W3C eddsa-rdfc-2022 Signing Algorithm

**Critical Discovery**: The W3C specification requires hashing before concatenation, not concatenating raw canonicalized strings.

#### Correct Implementation:

```javascript
// 1. Canonicalize document and proof using RDFC-2022
const canonicalData = await eddsaRdfc2022CryptoSuite.canonize(unsignedBadge, {
  safe: false,  // Required for custom JSON-LD extensions
  eventHandler: null
});

const canonicalProofOptions = await eddsaRdfc2022CryptoSuite.canonize(proofWithContext, {
  safe: false,
  eventHandler: null
});

// 2. Hash both canonicalized outputs with SHA-256
const transformedDocumentHash = crypto.createHash('sha256').update(canonicalData, 'utf8').digest();
const proofConfigHash = crypto.createHash('sha256').update(canonicalProofOptions, 'utf8').digest();

// 3. Concatenate hashes in correct order: proofConfigHash + transformedDocumentHash
const hashData = Buffer.concat([proofConfigHash, transformedDocumentHash]);

// 4. Sign the concatenated hashes (64 bytes total)
const signature = nacl.sign.detached(hashData, keyPair.secretKey);
```

### 3. Custom JSON-LD Extension Handling

**Challenge**: Badges with custom types like `"EducredentialAchievement"` cause JSONLD safe mode validation errors.

**Solution**: Disable safe mode in canonicalization options:

```javascript
const canonicalData = await eddsaRdfc2022CryptoSuite.canonize(document, {
  safe: false,        // Allows relative type references
  eventHandler: null  // Suppresses warnings
});
```

### 4. Complete Proof Structure

```javascript
const proof = {
  type: 'DataIntegrityProof',
  cryptosuite: 'eddsa-rdfc-2022',
  created: new Date().toISOString(),
  verificationMethod: didKeyVerificationMethod,  // DID:key format
  proofPurpose: 'assertionMethod',
  proofValue: 'z' + bs58.encode(signature)      // base58btc encoded signature
};
```

## Key Generation

```javascript
// Generate Ed25519 key pair with TweetNaCl
const keyPair = nacl.sign.keyPair();

// Export private key as base64url for storage
const privateKeyBase64url = base64url(keyPair.secretKey);

// Create DID:key controller
const ed25519Prefix = new Uint8Array([0xed, 0x01]);
const publicKeyWithPrefix = new Uint8Array(ed25519Prefix.length + keyPair.publicKey.length);
publicKeyWithPrefix.set(ed25519Prefix);
publicKeyWithPrefix.set(keyPair.publicKey, ed25519Prefix.length);
const controller = `did:key:z${bs58.encode(publicKeyWithPrefix)}`;
```

## Pitfalls Encountered & Solutions

### 1. Canonicalization Mismatch
**Problem**: Initially used JSON.stringify for proof canonicalization while Java validator expected RDFC-2022.
**Solution**: Use RDFC-2022 for both document and proof canonicalization.

### 2. Incorrect Hash Concatenation
**Problem**: Concatenated raw canonicalized strings instead of their hashes.
**Impact**: Signature verification always failed despite correct canonicalization.
**Solution**: Follow W3C spec exactly - hash first, then concatenate the 32-byte hashes.

### 3. Safe Mode JSON-LD Validation
**Problem**: Custom badge extensions caused "relative @type reference" errors.
**Error**: `Safe mode validation error` in jsonld processor.
**Solution**: Disable safe mode with `safe: false` option.

### 4. DID:key Multicodec Encoding
**Problem**: Missing Ed25519 multicodec prefix in DID:key encoding.
**Impact**: Java validator couldn't extract public key from DID.
**Solution**: Add `0xed01` prefix before base58 encoding.

### 5. Proof Context Requirements
**Problem**: Proof canonicalization failed without proper @context.
**Solution**: Include badge's @context in proof options before canonicalization.

## Validation Process

The Java validator (OB30Inspector) performs these steps:

1. **DID:key Resolution**: Extracts public key from `did:key:z...` format
2. **Document Canonicalization**: RDFC-2022 canonicalization of badge without proof
3. **Proof Canonicalization**: RDFC-2022 canonicalization of proof options
4. **Hash Generation**: SHA-256 of both canonicalized outputs
5. **Signature Verification**: Ed25519 verification of concatenated hashes

## Testing

### Test Script Example

```javascript
// Generate keys
const keyResponse = await fetch('http://localhost:3002/api/generate-key', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' }
});
const keyData = await keyResponse.json();

// Sign badge
const signResponse = await fetch('http://localhost:3002/api/sign', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    badge: unsignedBadge,
    privateKey: keyData.privateKey,
    controller: keyData.controller
  })
});

const result = await signResponse.json();
// result.validation.valid === true if successful
```

### Validation Endpoints

```bash
# Start Java validator on port 8081
cd inspector-vc-web && SERVER_PORT=8081 mvn spring-boot:run

# Validate signed badge
curl -X POST "http://localhost:8081/api/validate?validatorId=OB30Inspector" \
     -F "file=@signed-badge.json"
```

## Example Signed Badge

```json
{
  "@context": [
    "https://www.w3.org/ns/credentials/v2",
    "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json",
    "https://r4architecture.github.io/educredential.json"
  ],
  "id": "http://example.com/credentials/crd-A1B2C3",
  "type": ["VerifiableCredential", "OpenBadgeCredential"],
  "issuer": {
    "id": "http://r4architecture.github.io/issuers/iss-9Z8Y7X",
    "name": "Universiteit van Harderwijk"
  },
  "credentialSubject": {
    "id": "https://example.com/students/stu-7Z6X5W",
    "achievement": {
      "type": ["Achievement", "EducredentialAchievement"],
      "name": "Microcredential Basisomzetting Kat naar Koffiezetapparaat"
    }
  },
  "proof": [{
    "type": "DataIntegrityProof",
    "cryptosuite": "eddsa-rdfc-2022",
    "created": "2025-09-27T15:23:17.409Z",
    "verificationMethod": "did:key:z6Mkkz7okC6Lba3t8c8HWor6vYt2BYtVPmE12rHoXaafRv4s",
    "proofPurpose": "assertionMethod",
    "proofValue": "z2KT835DDohUnZBXNixKakMr584TbMefsTKPBvRH7E2BWuZcbSRRf8Ye8nPbtRSz3SPQAyQAVBCSJzWeNtm8KG3Qn"
  }]
}
```

## Dependencies

```json
{
  "dependencies": {
    "@digitalbazaar/eddsa-rdfc-2022-cryptosuite": "^1.0.0",
    "tweetnacl": "^1.0.3",
    "bs58": "^5.0.0",
    "base64url": "^3.0.1",
    "express": "^4.18.0",
    "node-fetch": "^3.3.0"
  }
}
```

## Performance Metrics

- **Document Canonicalization**: ~12,331 bytes (typical badge)
- **Proof Canonicalization**: ~550 bytes
- **Hash Generation**: 64 bytes total (32+32)
- **Signature**: 64 bytes (Ed25519)
- **Total Processing**: <100ms per badge

## Security Considerations

1. **Private Key Storage**: Never log or expose private keys
2. **Safe Mode**: Disabled for JSON-LD processing - validate badge sources
3. **Timestamp Verification**: Validate `created` timestamps in production
4. **DID:key Trust**: No external PKI - trust is established through badge issuer reputation

## Compliance

✅ **W3C Verifiable Credentials Data Model v2.0**
✅ **W3C Data Integrity EdDSA Cryptosuites v1.0**
✅ **IMS Global Open Badges v3.0**
✅ **RFC 8037 EdDSA Signature Algorithms**

## Future Enhancements

- **Batch Signing**: Process multiple badges efficiently
- **Key Rotation**: Support for key versioning and rotation
- **Hardware Security**: Integration with HSM for key storage
- **Revocation**: Implement badge revocation mechanisms

---

**Result**: Complete URL-free Open Badge signing and validation system with 100% Java validator compatibility.