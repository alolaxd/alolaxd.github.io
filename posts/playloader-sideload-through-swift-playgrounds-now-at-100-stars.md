---
title: "PlayLoader: sideload through Swift Playgrounds, now at 100 stars!"
date: 2026-12-17
description: ""
tags: []
draft: false
---

# PlayLoader: sideload through Swift Playgrounds!

You can now install [SideStore](https://sidestore.io) (or sideload any .ipa) on an iPad without a computer, using a Swift Playgrounds app called **PlayLoader**. I'm one of the lead contributors, and in honor of it reaching 100 STARS (thank you so much :3) i’m making this post to talk about it.

## Why it was hard

Sideloading has always needed a computer for the first install. Swift Playgrounds can build and run apps on an iPad, but only from Swift source code. It can't build Rust, C or C++, or link prebuilt libraries. That rules out almost every sideloading tool, so we rewrote what we needed in pure Swift:

| Normally | PlayLoader |
| --- | --- |
| em_proxy (Rust) | [PlayProxy](https://github.com/PlayLoader/PlayProxy) |
| libimobiledevice / idevice | [swift-rsd](https://github.com/IntelRyzenYT/swift-rsd) |
| AltSign, zsign, anisette clients | [StosSign](https://github.com/stossy11/StosSign) by stossy11 |

PlayProxy is my Swift port of em_proxy. It loops VPN traffic back to the device by swapping each packet's source and destination addresses:

```swift
for i in 0..<4 { bytes.swapAt(12 + i, 16 + i) }
```

iPadOS 27 can pair with itself, so PlayLoader pairs, signs in to your Apple ID, signs SideStore and installs it, all on the iPad.

## How to use it

You'll need an iPad on iPadOS 27 or later, Swift Playgrounds and WireGuard.

1. Download PlayLoader from [Releases](https://github.com/PlayLoader/PlayLoader/releases)
2. Import the SideStore `.conf` into WireGuard and turn it on
3. Run PlayLoader in Swift Playgrounds and follow the steps

iPhone isn't supported **yet**, because Swift Playgrounds isn't on iPhone. (Until we find a method)

## My part

I worked on PlayProxy, the install and signing flow, the switch to StosSign, and fixes to swift-rsd. Thanks to the [rest of the PlayLoader team](https://github.com/PlayLoader), [stossy11](https://github.com/stossy11) for [StosSign](https://github.com/stossy11/StosSign), and the [Sidestore team](https://github.com/SideStore).

[PlayLoader on GitHub](https://github.com/PlayLoader/PlayLoader)