# Examples

This directory contains working examples and test files for the URL-free Open Badge signer.

## Files

### `test-badge-unsigned.json`
An example Open Badge v3 credential without a proof. This badge includes:
- Standard Open Badge v3 structure
- Custom `EducredentialAchievement` extension
- Complex achievement alignment with ESCO and DigiComp frameworks
- Example university issuer profile

### `test-result-signed.json`
The same badge after signing with our URL-free implementation. Contains:
- Complete `DataIntegrityProof` with `eddsa-rdfc-2022` cryptosuite
- DID:key verification method (URL-free)
- Valid signature that passes Java OB30Inspector validation

### `test-signing-simple.js`
Complete end-to-end test script that:
1. Generates new Ed25519 key pair
2. Loads the unsigned badge
3. Signs the badge using our API
4. Validates the result with Java validator
5. Saves the signed badge

## Running the Example

```bash
# Make sure both servers are running:
# Terminal 1: Credential signer
npm start

# Terminal 2: Java validator (optional)
cd ../inspector-vc-web
SERVER_PORT=8081 mvn spring-boot:run

# Terminal 3: Run the test
node examples/test-signing-simple.js
```

## Expected Output

```
🚀 Testing complete signing and validation workflow...

1️⃣ Generating new key pair...
✅ Generated keys:
   Controller: did:key:z6Mk...

2️⃣ Loading unsigned badge...
✅ Loaded badge: http://example.com/credentials/crd-A1B2C3

3️⃣ Signing badge and validating...
✅ Badge signed successfully!
   Proof type: DataIntegrityProof
   Cryptosuite: eddsa-rdfc-2022

4️⃣ Java Validator Results:
🎯 VALIDATION: ✅ PASSED
   The signed badge was successfully validated!

📄 Signed badge saved as: test-result-signed.json
```

## Key Features Demonstrated

- **URL-free verification** - DID:key contains embedded public key
- **W3C compliance** - Exact eddsa-rdfc-2022 implementation
- **Custom extensions** - Handles EducredentialAchievement type
- **Full validation** - Passes official Java validator
- **Production ready** - Robust error handling and logging

## Badge Content

The example badge represents a humorous but technically complete microcredential:
- **Title**: "Microcredential Basisomzetting Kat naar Koffiezetapparaat"
- **Translation**: "Basic Cat to Coffee Machine Transmutation Microcredential"
- **Issuer**: Universiteit van Harderwijk (University of Harderwijk)
- **Achievement**: 3 ECTS credits for magical transmutation skills
- **Grade**: 8.5/10

Despite the whimsical content, this badge demonstrates all the serious technical requirements for Open Badges v3 compliance.