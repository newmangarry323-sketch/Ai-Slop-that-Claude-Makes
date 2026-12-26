// Types that turn into numbers by themselves can be calculated with, as LayerMask is in games.
using System;

struct Mask
{
    public int value;
    public Mask(int v) { value = v; }
    public static implicit operator int(Mask m) => m.value;
    public static implicit operator Mask(int v) => new Mask(v);
}

class Metres
{
    public float amount;
    public static implicit operator float(Metres m) => m.amount;
}

struct Switch
{
    public bool on;
    public static implicit operator bool(Switch s) => s.on;
}

class Program
{
    static void Main()
    {
        Mask mask = 5, other = 1 << 3;
        Console.WriteLine(mask & 4);
        Console.WriteLine((mask & (1 << 1)) != 0);
        Console.WriteLine(mask | other);
        Console.WriteLine(mask ^ 1);
        Console.WriteLine(~mask);
        Console.WriteLine(-mask);
        Console.WriteLine(mask + 1);
        Console.WriteLine(mask * 2.5f);
        Console.WriteLine(1 << mask);
        Console.WriteLine(mask << 2);
        Console.WriteLine(mask == 5);
        Console.WriteLine(mask != other);
        Console.WriteLine(mask > 4 && other >= 8);
        mask |= 2; Console.WriteLine(mask.value);
        mask &= ~1; Console.WriteLine(mask.value);
        mask += 10; Console.WriteLine(mask.value);

        var far = new Metres { amount = 2.5f };
        Console.WriteLine(far * 2);
        Console.WriteLine(far / 2f + far);
        Console.WriteLine(far < 3);
        Console.WriteLine(-far);

        var light = new Switch { on = true };
        Console.WriteLine(!light);
        Console.WriteLine(light && mask > 0);
        Console.WriteLine(light ? "on" : "off");
        Console.WriteLine(light & false);
        int n = 0; if (light || n++ > 0) n += 10; Console.WriteLine(n);
        Console.WriteLine("mask " + (mask & 7));
    }
}
