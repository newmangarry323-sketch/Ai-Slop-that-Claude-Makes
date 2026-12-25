using System;
class Program {
  static float Len(float x, float y, float z) => MathF.Sqrt(x * x + y * y + z * z);
  static void Main() {
    float a = MathF.Sin(1f), b = MathF.Sqrt(2f), c = a * b + 0.1f; Console.WriteLine($"{a} {b} {c} {Len(1.1f, 2.2f, 3.3f)} {MathF.Pow(1.1f, 3f)} {MathF.Atan2(1f, 2f)} {MathF.PI} {MathF.Round(2.5f)} {MathF.Floor(-1.2f)}");
    float sum = 0; for (int i = 0; i < 1000; i++) sum += 0.1f; Console.WriteLine(sum); double d = a; Console.WriteLine(d.ToString("R") + " " + (double)(0.1f * 3) + " " + (a > 0.8414709f) + " " + (float)(1 / 3.0) + " " + 1f / 3); float[] fs = { 0.1f, 0.2f }; fs[0] += fs[1]; Console.WriteLine(fs[0] + " " + (fs[0] == 0.3f)); float n = 16777216f; n++; Console.WriteLine(n); int q = (int)(0.7f * 10); Console.WriteLine(q + " " + (int)(0.29f * 100f) + " " + (int)(0.29 * 100));
  }
}
