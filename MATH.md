# The mathematics of the Video Library of Babel

Imagine numbering every possible frame. A film becomes an ordered list of those numbers. Reading the list backwards through the decoder gives us the images again. The server never needs to keep a copy.

The key trade-off is that **the full location carries the information needed to reconstruct the film**. The wall, shelf and book are only a short catalog label.

## 1. What counts as a film?

[The browser decoder](public/decoder.js) uses a local video element and canvas to sample up to 30 seconds at 8 frames per second. Each frame is 96 pixels wide and 54 pixels high, with 256 possible shades of gray per pixel. The result has no audio.

There are $96 \times 54 = 5{,}184$ pixels per frame. Because each pixel can be chosen independently, the number of possible frames is

$$
B = 256^{5184} = 2^{41472}.
$$

That number has 12,485 decimal digits. A film of exactly $n$ frames has $B^n$ possible forms, since both order and repetition matter. Counting every allowed length gives

$$
N = \sum_{n=1}^{240} B^n = \frac{B^{241}-B}{B-1}.
$$

This includes every possible silent grayscale sequence within those limits. Two different uploads can produce the same sequence if they differ only in sound, color, discarded detail or footage after 30 seconds. Section 7 covers original files.

## 2. Give each frame a number

Read pixels from left to right, one row at a time. If their brightness values are $b_0,\ldots,b_{5183}$, their base-256 number is

$$
F = \sum_{i=0}^{5183} b_i \cdot 256^{5183-i}.
$$

All black gives $0$, all white gives $B-1$, and every number in between represents exactly one frame. Always restore the full 5,184 bytes, including leading zeroes.

The [browser implementation](public/app.js) shuffles this numbering with a reversible permutation. It works on four bytes at a time, so it never needs arithmetic on a 12,485-digit integer. This is the project's own algorithm inspired by the Library of Babel.

## 3. Shuffle a frame and undo the shuffle

Group the pixels into 1,296 unsigned 32-bit words, most significant byte first. Use these constants from the function **shuffle**.

| Symbol | Value | Meaning |
|---|---:|---|
| $m$ | $2^{32}$ | Arithmetic wraps at this value |
| $a$ | 1,664,525 | Multiplier |
| $c$ | 1,013,904,223 | Increment |
| $p_0$ | 0x42414245 | Initial value for every frame |

For word $x_i$, encode it as $y_i$ and carry the encoded value forward. The symbol $\oplus$ means bitwise XOR.

$$
y_i = \big(a(x_i \oplus p_i)+c\big) \bmod m,
\qquad p_{i+1}=y_i.
$$

Because $a$ is odd, it has no common factor with $2^{32}$ except 1. Its modular inverse exists and satisfies

$$
1{,}664{,}525 \cdot 4{,}276{,}115{,}653 \equiv 1 \pmod{2^{32}}.
$$

Subtract the increment, multiply by that inverse, then XOR with the same previous value.

$$
x_i = \big(4{,}276{,}115{,}653(y_i-c) \bmod m\big) \oplus p_i.
$$

XOR cancels itself. The decoder knows the first value $p_0$ and can read every later $p_i$ from the preceding encoded word. This proves that each encoded frame has exactly one original. Resetting the chain at each frame gives an identical frame the same address anywhere in any film.

### Worked example

Suppose the first four pixels have brightness values 0, 1, 2 and 3. All values below are hexadecimal.

    Original word                 00010203
    XOR with 42414245             42404046
    Multiply, add, wrap           7A241AED
    Subtract, multiply by inverse 42404046
    XOR with 42414245             00010203

The next word uses 7A241AED as its previous value.

## 4. Combine the frames into one location

Let $E_i$ be the number represented by the shuffled bytes of frame $i$. Treat each frame as one digit in base $B$. For a known length $n$, the film number is

$$
V = \sum_{i=0}^{n-1} E_i B^{n-1-i}.
$$

For example, three frames numbered 7, 0 and 12 give $7B^2+12$. Taking the remainder modulo $B$ recovers 12. Dividing by $B$ and discarding the remainder exposes 0, then 7.

If you want **one zero-based integer across every length**, count all shorter films first.

$$
R = \sum_{k=1}^{n-1} B^k + V.
$$

This prevents a one-frame film numbered 7 from colliding with a two-frame film numbered 0, 7. The app uses an equivalent representation that preserves length directly. It concatenates fixed-width shuffled frames and converts the bytes to Base64.

    V1.<eight hexadecimal checksum digits>.<Base64 of shuffled frames>

Each frame takes exactly $5184 / 3 \times 4 = 6912$ Base64 characters. No padding is needed. The complete address has $12+6912n$ characters.

| Duration | Frames | Address characters |
|---|---:|---:|
| One frame | 1 | 6,924 |
| 1 second | 8 | 55,308 |
| 30 seconds | 240 | 1,658,892 |

To extract a single frame, take its 6,912-character block from the payload and recompute the checksum for that frame's shuffled bytes.

## 5. Wall, shelf and book

The function **checksum** computes FNV-1a over the shuffled bytes $d_j$.

$$
h_0=2166136261, \qquad
h_{j+1}=((h_j \oplus d_j) \cdot 16777619) \bmod 2^{32}.
$$

Let $h$ be the final checksum. The viewer derives its labels as follows.

$$
\begin{aligned}
\text{Wall} &= 1+(\lfloor h/160\rfloor \bmod 4) \\
\text{Shelf} &= 1+(\lfloor h/32\rfloor \bmod 5) \\
\text{Book} &= 1+(h \bmod 32).
\end{aligned}
$$

There are only $4 \times 5 \times 32 = 640$ labels. Many films share each label. Even the entire 32-bit checksum can collide. Its purpose is to catch accidental changes. The full payload uniquely specifies the film.

## 6. Why a short address cannot recover every film

An address of $k$ bits has at most $2^k$ values. To distinguish every film of $n$ frames, the pigeonhole principle requires

$$
2^k \geq 2^{41472n}
\quad\Longrightarrow\quad k \geq 41472n.
$$

For 30 seconds this is 9,953,280 bits, or 1,244,160 bytes, before text encoding. Compression can shorten some films. No lossless scheme can make every possible film shorter. A short random seed can generate a reproducible subset of the library.

## 7. Exact original files

**BEX1** bypasses frame sampling. It encodes the original file bytes, preserving sound, color, timing and container metadata. For each byte $x$ the app computes

$$
y = (13x+37) \bmod 256, \qquad
x = 197(y-37) \bmod 256.
$$

This works because $13 \cdot 197 = 2561 = 10 \cdot 256+1$. For example, byte 42 becomes 71 and decodes back to 42.

A 16-byte header stores the four bytes BEX1, a four-byte space-padded extension field and eight hexadecimal FNV-1a digits computed over the original bytes. An input of $L$ bytes therefore produces an address file of $L+16$ bytes. The app accepts local files up to 128 MiB. The original filename is not stored.

Both formats are reversible by design. Anyone with the address can recover its contents. Neither format provides encryption or authentication.

## 8. Why Random looks like static

Random samples eight frames of uniformly random pixel bytes. Every particular one-second sequence has probability $2^{-331776}$, including a specific recording of a sunset. Most sequences have no recognizable structure. The library includes images of imagined pasts and futures, but an address alone tells us nothing about whether an event happened.

Saved V1 addresses always decode to the same sampled pixels under the V1 rules. Sampling the same source in another browser or decoder version may produce different samples. Use BEX1 when the original bytes matter.
