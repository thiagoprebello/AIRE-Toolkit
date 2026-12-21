# Third-party dependencies and notices

The private review tree includes the AIRE sources, owned fixtures, manifests, and third-party notice texts. Tools and models are separately obtained from their official distributions. Permission to use a tool does not establish permission to republish its release archive. Preserve the licenses, notices and bundled component obligations of any distribution you assemble.

| Component | Upstream license or terms | Release treatment |
| --- | --- | --- |
| Codex CLI | [Apache 2.0](https://github.com/openai/codex/blob/main/LICENSE) and separate hosted service terms | Official archive only |
| Claude Code | [Anthropic terms](https://code.claude.com/docs/en/legal-and-compliance) | Official npm archive only; not redistributed |
| REA | [MIT](https://github.com/morluto/rea/blob/main/LICENSE) with package-specific notices | Official package and optional skill |
| Superpowers | [MIT at the pinned revision](https://github.com/obra/superpowers/blob/22f0b463e7a5e579904dd6211a520321035526f7/LICENSE) | Optional upstream skills; notice retained |
| Ghidra | [Apache 2.0](https://github.com/NationalSecurityAgency/ghidra/blob/master/LICENSE) plus distribution notices | Official release archive |
| Node.js | [MIT and bundled notices](https://github.com/nodejs/node/blob/main/LICENSE) | Official Windows x64 archive |
| Python | [PSF licenses and additional notices](https://docs.python.org/3/license.html) | Official package, optional |
| Eclipse Temurin JDK | [OpenJDK terms](https://openjdk.org/legal/gplv2+ce.html), GPLv2 with Classpath Exception and distribution notices | Official Adoptium archive |
| PortableGit | [Git for Windows distribution](https://gitforwindows.org/), Git GPLv2 plus bundled component terms | Official portable release |
| RenderDoc | [MIT](https://github.com/baldurk/renderdoc/blob/v1.x/LICENSE.md) plus distribution notices | Official release, optional |
| x64dbg | [GPL terms](https://github.com/x64dbg/x64dbg) and bundled notices | Official release; preserve corresponding-source obligations if redistributing |
| Process Monitor | [Microsoft Sysinternals license terms](https://learn.microsoft.com/en-us/sysinternals/license-terms) | Obtain directly from Microsoft |
| PresentMon | [MIT repository license](https://github.com/GameTechDev/PresentMon/blob/main/LICENSE.txt) and distribution notices | Official release, optional |
| AMD Developer Tools | [Per-tool GPUOpen terms](https://gpuopen.com/tools/) for RGA, RGP, RGD and the Developer Tool Suite | Obtain each release from AMD. A license for one tool is not a grant for the suite |
| Transformers.js | [Apache 2.0](https://github.com/huggingface/transformers.js/blob/main/LICENSE) | npm lockfile; provision locally |
| ONNX Runtime | [MIT](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) plus bundled notices | npm lockfile and native checksums; provision locally |
| multilingual-e5-small | [MIT model card](https://huggingface.co/intfloat/multilingual-e5-small) and [pinned ONNX export](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78) | Download the pinned files and verify all hashes |

The table records upstream terms. Redistribution of complete executable archives has not been granted through this release. Use [the artifact manifest](config/observed-versions.json) for the pinned downloads with recorded hashes and [the embedding manifest](config/intelligence.json) for the local encoder.

## AIRE source license

AIRE's original source is licensed under the [MIT License](LICENSE). Existing third-party licenses and notices remain attached to their respective components. The project license does not grant rights to external tools, models or software under investigation.
