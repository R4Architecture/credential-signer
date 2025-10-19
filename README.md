# URL-Free Open Badge Signer

A complete implementation for signing Open Badges v3 without external URL dependencies using W3C Data Integrity and DID:key verification methods.

## 🎯 Key Features

- ✅ **Complete URL-free verification** - No external URL resolution required
- ✅ **W3C Data Integrity compliant** - Full eddsa-rdfc-2022 implementation
- ✅ **Java validator compatible** - Passes OB30Inspector validation
- ✅ **Production ready** - Robust error handling and comprehensive logging
- ✅ **Custom badge extensions** - Handles non-standard JSON-LD types

## 🚀 Quick Start

### Prerequisites

- Node.js 16+
- Java 11+ (for validation)

### Installation

```bash
npm install
```

### Start the Signer

```bash
npm start
# Server starts on http://localhost:3002
```

### Start the Java Validator (Optional)

```bash
# If you do not have the latest version of the 1Edtech credentials validator, obtain it on github and clone it
cd ..
git clone https://github.com/1EdTech/digital-credentials-public-validator.git

# In a separate terminal, navigate to inspector-vc-web
cd ../digital-credentials-public-validator/inspector-vc-web
SERVER_PORT=8081 mvn spring-boot:run
```

## 📖 Usage

### Web Interface

Open http://localhost:3002 in your browser for the interactive signing interface.

### API Endpoints

#### Generate Key Pair
```bash
curl -X POST http://localhost:3002/api/generate-key \
     -H "Content-Type: application/json"
```

#### Sign Badge
```bash
curl -X POST http://localhost:3002/api/sign \
     -H "Content-Type: application/json" \
     -d '{
       "badge": {...},
       "privateKey": "...",
       "controller": "did:key:..."
     }'
```

### Command Line Testing

```bash
node examples/test-signing-simple.js
```

## 📁 Project Structure

```
credential-signer/
├── server.js                 # Main signing server
├── index.html               # Web interface
├── package.json             # Dependencies
├── examples/                # Example files and tests
│   ├── test-badge-unsigned.json
│   ├── test-result-signed.json
│   └── test-signing-simple.js
├── docs/                    # Documentation
│   └── URL-FREE-BADGE-SIGNING.md
└── contexts/                # JSON-LD context files
```

## 🔧 Implementation Highlights

### DID:key Format
```javascript
// Ed25519 multicodec prefix + public key + base58btc encoding
const didKey = `did:key:z${base58.encode(ed25519Prefix + publicKey)}`;
```

### W3C eddsa-rdfc-2022 Signing
```javascript
// 1. RDFC-2022 canonicalization
// 2. SHA-256 hashing
// 3. Correct hash concatenation: proofConfigHash + documentHash
// 4. Ed25519 signature
```

### URL-Free Verification
- Public keys embedded directly in DID:key format
- No external resolution required
- Completely offline verification capability

## 📚 Documentation

- **[Complete Implementation Guide](docs/URL-FREE-BADGE-SIGNING.md)** - Detailed technical documentation
- **[Examples](examples/)** - Working code examples and test badges

## 🔍 Validation

The system integrates with the official IMS Global OB30Inspector Java validator to ensure full compliance with Open Badges v3 standards.

### Validation Results
- ✅ **DID:key resolution** - Public key extraction working
- ✅ **RDFC-2022 canonicalization** - Perfect hash matching
- ✅ **Signature verification** - Complete end-to-end validation
- ✅ **Custom extensions** - Support for EducredentialAchievement and others

## 🛠️ Technology Stack

- **Node.js** - Server runtime
- **Express** - Web framework
- **TweetNaCl** - Ed25519 cryptography
- **@digitalbazaar/eddsa-rdfc-2022-cryptosuite** - W3C canonicalization
- **bs58** - Base58 encoding for DID:key format

## 📄 License

[Your License Here]

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📞 Support

For issues and questions, please refer to the [detailed documentation](docs/URL-FREE-BADGE-SIGNING.md) or open an issue.

---

**Achievement Unlocked**: Complete URL-free Open Badge signing and validation! 🎉