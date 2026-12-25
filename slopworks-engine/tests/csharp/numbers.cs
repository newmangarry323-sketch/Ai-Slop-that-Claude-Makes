using System;

class Program {
  static void Show(string label, object value) { Console.WriteLine(label + ": " + value); }

  static void Main() {
    // Whole numbers divide towards zero and wrap around when they overflow.
    int a = 7, b = 2;
    Console.WriteLine(a / b);
    Console.WriteLine(-a / b);
    Console.WriteLine(-a % b);
    Console.WriteLine(a % -b);
    int max = int.MaxValue;
    max++;
    Console.WriteLine(max);
    max = int.MaxValue;
    Console.WriteLine(max + 1);
    Console.WriteLine(max * 2);
    Console.WriteLine(unchecked(max * max));
    int hash = 17;
    for (int i = 0; i < 10; i++) hash = hash * 31 + i;
    Console.WriteLine(hash);
    Console.WriteLine(-0 == 0);
    Console.WriteLine(-4 % 2);

    // Unsigned, long, short, byte.
    uint u = 3000000000;
    u += 2000000000;
    Console.WriteLine(u);
    Console.WriteLine(u / 7);
    uint zero = 0;
    zero--;
    Console.WriteLine(zero);
    long big = 1L << 40;
    Console.WriteLine(big);
    Console.WriteLine(big / 3);
    Console.WriteLine((int)big);
    Console.WriteLine((int)(big + 5));
    Console.WriteLine((long)max * 10);
    byte by = 250;
    by += 10;
    Console.WriteLine(by);
    int threeHundred = 300; Console.WriteLine((byte)threeHundred);
    Console.WriteLine((byte)(-1 & 0xFF));
    int twoHundred = 200; sbyte sb = (sbyte)twoHundred;
    Console.WriteLine(sb);
    int forty = 40000; short sh = (short)forty;
    Console.WriteLine(sh);
    ushort us = 65535;
    us++;
    Console.WriteLine(us);

    // Shifts and bits.
    Console.WriteLine(1 << 5);
    Console.WriteLine(-16 >> 2);
    Console.WriteLine(0xF0F0 & 0x0FF0);
    Console.WriteLine(0xF0F0 | 0x0FF0);
    Console.WriteLine(0xF0F0 ^ 0x0FF0);
    Console.WriteLine(~5);
    int mask = 0;
    mask |= 1 << 3;
    mask |= 1 << 1;
    mask &= ~(1 << 3);
    Console.WriteLine(mask);
    uint fnv = 2166136261; Console.WriteLine(fnv * 16777619u);

    // char is a number underneath.
    char c = 'a';
    c++;
    Console.WriteLine(c);
    Console.WriteLine(c + 1);
    Console.WriteLine((char)(c + 1));
    Console.WriteLine((int)'A');
    Console.WriteLine('z' - 'a');
    Console.WriteLine("x" + 'y' + 1);
    Console.WriteLine('5' - '0');

    // Decimals.
    float f = 0.1f + 0.2f;
    Console.WriteLine(f);
    Console.WriteLine(0.1 + 0.2);
    Console.WriteLine(1f / 3f);
    Console.WriteLine(1.0 / 3.0);
    Console.WriteLine(5f);
    Console.WriteLine(5.0);
    Console.WriteLine(2.5f);
    Console.WriteLine(1e10f);
    Console.WriteLine(1e15);
    Console.WriteLine(1e14);
    Console.WriteLine(123456789f);
    Console.WriteLine(1234567.0);
    Console.WriteLine(0.0001f);
    Console.WriteLine(0.00001f);
    Console.WriteLine(1e-7);
    Console.WriteLine(3.4e38f);
    Console.WriteLine(1f / 0f);
    Console.WriteLine(-1.0 / 0.0);
    Console.WriteLine(0.0 / 0.0);
    Console.WriteLine(float.IsNaN(0f / 0f));
    Console.WriteLine(7 / 2 * 2.0);
    Console.WriteLine(7 / 2.0);
    Console.WriteLine((int)3.99f);
    Console.WriteLine((int)-3.99f);
    Console.WriteLine(3 + 0.5f);
    double d = 1.5; float g = (float)d; int n = (int)g;
    Console.WriteLine(d + " " + g + " " + n);
    Show("boxed float", 0.1f + 0.7f);
    Show("boxed double", 1.0);
    Show("boxed int", 42);
    Show("boxed char", 'q');
    Show("boxed bool", true);
    Show("boxed long", 5L);
    Show("null", null);

    // Math.
    Console.WriteLine(Math.Max(3, 8) + Math.Min(2, 1));
    Console.WriteLine(Math.Abs(-4.5));
    Console.WriteLine(Math.Round(2.5) + " " + Math.Round(3.5) + " " + Math.Round(-2.5));
    Console.WriteLine(Math.Round(3.14159, 2));
    Console.WriteLine(Math.Floor(-1.5) + " " + Math.Ceiling(-1.5) + " " + Math.Truncate(-1.5));
    Console.WriteLine(Math.Sqrt(2));
    Console.WriteLine(Math.Pow(2, 10));
    Console.WriteLine(Math.Sign(-3) + Math.Sign(0) + Math.Sign(9));
    Console.WriteLine(Math.Clamp(15, 0, 10));
    Console.WriteLine(MathF.Sqrt(16f) + MathF.PI);

    // Formats.
    Console.WriteLine(3.14159.ToString("F2"));
    Console.WriteLine(2.5f.ToString("F0") + " " + 3.5f.ToString("0") + " " + (-2.345).ToString("F2"));
    Console.WriteLine(1234567.891.ToString("N2"));
    Console.WriteLine(1234567.ToString("N0"));
    Console.WriteLine(42.ToString("D5"));
    Console.WriteLine((-42).ToString("D5"));
    Console.WriteLine(255.ToString("X"));
    Console.WriteLine(255.ToString("x4"));
    Console.WriteLine((-1).ToString("X"));
    Console.WriteLine(0.256.ToString("P1"));
    Console.WriteLine(12345.678.ToString("E3"));
    Console.WriteLine(12.3.ToString("000.00"));
    Console.WriteLine(12.3.ToString("#.##"));
    Console.WriteLine(0.5.ToString("#.##"));
    Console.WriteLine(1234567.ToString("#,##0"));
    Console.WriteLine(0.ToString("#"));
    Console.WriteLine(7.ToString("00"));
    Console.WriteLine(0.75.ToString("0%"));
    Console.WriteLine((-5).ToString("0.0;(0.0)"));
    Console.WriteLine(1.005.ToString("0.00"));
    Console.WriteLine(1e21.ToString("0"));
    Console.WriteLine(0.1f.ToString("G3") + " " + 1234.5678f.ToString("G3"));
    Console.WriteLine((0.1f).ToString("F10"));

    // Reading numbers.
    Console.WriteLine(int.Parse("  42 ") + 1);
    Console.WriteLine(float.Parse("2.5") * 2);
    int parsed;
    Console.WriteLine(int.TryParse("12x", out parsed) + " " + parsed);
    Console.WriteLine(int.TryParse("-12", out int other) + " " + other);
    Console.WriteLine(float.TryParse("1e3", out var asFloat) + " " + asFloat);
    Console.WriteLine(double.TryParse("", out double nothing) + " " + nothing);
    Console.WriteLine(int.MinValue + " " + byte.MaxValue + " " + uint.MaxValue + " " + long.MaxValue / 1000000000000);
    Console.WriteLine(float.MaxValue);
    Console.WriteLine(float.Epsilon > 0);

    // Conditional and compound.
    int score = 5;
    score += 3; score -= 1; score *= 4; score /= 3; score %= 5;
    Console.WriteLine(score);
    float speed = 2; speed *= 1.5f; speed /= 4; Console.WriteLine(speed);
    score = 10; score = (int)(score * 1.15f); Console.WriteLine(score);
    int i1 = 5; int i2 = i1++ + ++i1; Console.WriteLine(i1 + " " + i2);
    bool yes = true; yes &= false; Console.WriteLine(yes); yes |= true; Console.WriteLine(yes ^ true);
    Console.WriteLine(score > 5 ? "big" : "small");
    const int Size = 16; const float Half = Size / 2 + 0.5f;
    Console.WriteLine(Size * Size + " " + Half);
    Console.WriteLine(10 == 10.0);
    Console.WriteLine('a' < 'b');
    Console.WriteLine(1_000_000 + 0b1010 + 0xff);
    Console.WriteLine(5.CompareTo(3) + " " + 2.0.CompareTo(2.0) + " " + 'a'.CompareTo('c'));
    Console.WriteLine(5.Equals(5) + " " + 5.Equals(5.0));
    Console.WriteLine(Convert.ToInt32("12") + Convert.ToInt32(2.5) + Convert.ToInt32(3.5));
  }
}
