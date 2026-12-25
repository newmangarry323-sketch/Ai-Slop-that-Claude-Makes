using System;
using System.Collections.Generic;

namespace Zoo {
  interface INamed { string Name { get; } string Greet(string who); }
  interface IFeeds { void Feed(int amount); }

  abstract class Animal : INamed {
    public static int count;
    protected int hunger = 10;
    public string Name { get; private set; }
    public virtual int Legs => 4;
    public Animal(string name) { Name = name; count++; }
    public abstract string Sound();
    public virtual string Describe() { return Name + " has " + Legs + " legs and says " + Sound(); }
    public string Greet(string who) => $"{Name} greets {who}";
    public override string ToString() => "Animal " + Name;
  }

  class Dog : Animal, IFeeds {
    public Dog(string name) : base(name) { }
    public Dog() : this("Rex") { hunger += 5; }
    public override string Sound() { return "woof"; }
    public override string Describe() { return base.Describe() + "! Hunger " + hunger; }
    public void Feed(int amount) { hunger -= amount; if (hunger < 0) hunger = 0; }
    public int Hunger { get { return hunger; } set { hunger = value < 0 ? 0 : value; } }
  }
  class Puppy : Dog {
    public Puppy() : base("Bit") { }
    public sealed override string Sound() => "yip";
    public new int Hunger { get { return 99; } }
  }
  class Bird : Animal {
    public Bird(string n) : base(n) { }
    public override int Legs => 2;
    public override string Sound() => "tweet";
  }
}

class Counter {
  int[] data = new int[10];
  public int this[int i] { get { return data[i]; } set { data[i] = value * 2; } }
  public string this[string key] => "key:" + key;
  public static readonly string Kind = "counter";
  public const int Limit = 3;
  public int Total { get { int t = 0; foreach (int d in data) t += d; return t; } }
}

class Money {
  public int cents;
  public Money(int c) { cents = c; }
  public static Money operator +(Money a, Money b) => new Money(a.cents + b.cents);
  public static Money operator *(Money a, int n) { return new Money(a.cents * n); }
  public static Money operator -(Money a) { return new Money(-a.cents); }
  public static bool operator ==(Money a, Money b) { if (ReferenceEquals(a, null) || ReferenceEquals(b, null)) return ReferenceEquals(a, b); return a.cents == b.cents; }
  public static bool operator !=(Money a, Money b) => !(a == b);
  public static bool operator >(Money a, Money b) => a.cents > b.cents;
  public static bool operator <(Money a, Money b) => a.cents < b.cents;
  public static implicit operator Money(int c) => new Money(c);
  public static explicit operator int(Money m) => m.cents;
  public override bool Equals(object o) => o is Money m && m == this;
  public override int GetHashCode() => cents;
  public override string ToString() => "$" + (cents / 100.0).ToString("0.00");
}

static class Extensions {
  public static int Doubled(this int x) => x * 2;
  public static string Shout(this string s, int times = 1) { for (int i = 0; i < times; i++) s += "!"; return s.ToUpper(); }
  public static T Last<T>(this List<T> list) { return list[list.Count - 1]; }
}

class Outer {
  private int secret = 5;
  public enum Mode { Off, On }
  public class Inner { public Mode mode = Mode.On; public int Peek(Outer o) { return o.secret; } }
  public Inner Make() { return new Inner(); }
}

class Settings { public int volume = 5; public string name; public List<int> levels = new List<int>(); public Settings child; }

class Overloads {
  public string F(int x) => "int";
  public string F(float x) => "float";
  public string F(string x) => "string";
  public string F(object x) => "object";
  public string F(int x, int y) => "two";
  public string F(params int[] many) => "many " + many.Length;
  public string G(double d) => "double";
  public string G(long l) => "long";
}

class Program {
  static void Swap(ref int a, ref int b) { int t = a; a = b; b = t; }
  static bool Divide(int a, int b, out int result, out int rest) { if (b == 0) { result = rest = 0; return false; } result = a / b; rest = a % b; return true; }
  static int Sum(params int[] values) { int s = 0; foreach (var v in values) s += v; return s; }
  static string Opt(int a, string b = "def", float c = 1.5f) => a + b + c;
  static int Fact(int n) => n <= 1 ? 1 : n * Fact(n - 1);
  static void Grow(ref int[] array) { array = new int[array.Length + 1]; }
  static int calls;
  static bool Call(bool v) { calls++; return v; }

  static void Main() {
    Zoo.Dog dog = new Zoo.Dog();
    Zoo.Animal[] all = { dog, new Zoo.Bird("Kea"), new Zoo.Puppy() };
    foreach (Zoo.Animal a in all) Console.WriteLine(a.Describe());
    Console.WriteLine(Zoo.Animal.count + " " + all[1] + " " + dog.Hunger);
    dog.Feed(4); dog.Hunger -= 20; Console.WriteLine(dog.Hunger);
    Zoo.INamed named = all[2]; Console.WriteLine(named.Greet("you") + " " + named.Name);
    Zoo.Puppy pup = (Zoo.Puppy)all[2]; Console.WriteLine(pup.Hunger + " " + ((Zoo.Dog)pup).Hunger);
    Console.WriteLine((all[1] is Zoo.Dog) + " " + (all[0] is Zoo.IFeeds) + " " + (all[1] as Zoo.Dog == null));
    if (all[0] is Zoo.Dog found && found.Name == "Rex") Console.WriteLine("found " + found.Name);

    Counter c = new Counter(); c[2] = 5; c[3] = c[2] + 1; c[3]++; c[2] += 1;
    Console.WriteLine(c[2] + " " + c[3] + " " + c["k"] + " " + c.Total + " " + Counter.Kind + " " + Counter.Limit);

    Money m = new Money(150) + 75; m = m * 2; m += 50;
    Console.WriteLine(m + " " + (int)m + " " + (m == new Money(500)) + " " + (m != null) + " " + (m > 499) + " " + -m + " " + m.Equals(new Money(500)));
    Console.WriteLine(5.Doubled().Doubled() + " " + "hey".Shout() + " " + "hey".Shout(3) + " " + new List<int> { 4, 5, 6 }.Last());

    Outer outer = new Outer(); Outer.Inner inner = outer.Make(); Console.WriteLine(inner.mode + " " + inner.Peek(outer) + " " + (inner.mode == Outer.Mode.On));

    Settings set = new Settings { volume = 8, name = "x", levels = { 1, 2, 3 }, child = new Settings { name = "y" } };
    Console.WriteLine(set.volume + set.name + set.levels.Count + set.child.name + set.child.volume + (set.child.child == null) + (set.child?.child?.name ?? "none"));

    int p = 1, q = 2; Swap(ref p, ref q); Console.WriteLine(p + " " + q);
    int[] arr = { 1, 2, 3 }; Swap(ref arr[0], ref arr[2]); Console.WriteLine(arr[0] + "" + arr[1] + arr[2]); Grow(ref arr); Console.WriteLine(arr.Length);
    if (Divide(17, 5, out int res, out var rest)) Console.WriteLine(res + " r " + rest);
    Console.WriteLine(Divide(1, 0, out _, out _));
    Console.WriteLine(Sum() + " " + Sum(1, 2, 3) + " " + Sum(new int[] { 4, 5 }) + " " + Fact(10));
    Console.WriteLine(Opt(1) + " " + Opt(1, "z") + " " + Opt(1, c: 2f) + " " + Opt(b: "n", a: 3));

    Overloads o = new Overloads(); byte small = 1; long wide = 2;
    Console.WriteLine(o.F(1) + " " + o.F(1f) + " " + o.F("s") + " " + o.F(1.0) + " " + o.F(1, 2) + " " + o.F(1, 2, 3) + " " + o.F() + " " + o.F(small) + " " + o.F('c') + " " + o.F(null as object) + " " + o.G(1) + " " + o.G(1f) + " " + o.G(wide));

    int Local(int n) { return n == 0 ? 0 : n + Local(n - 1); }
    Console.WriteLine(Local(4) + " " + Later(3));
    int Later(int n) => n * p;

    bool r = Call(false) && Call(true); r = Call(true) || Call(false); r = Call(false) & Call(true); Console.WriteLine(calls + " " + r);
    int shadow = 3; { int inside = shadow * 2; shadow = inside; } { int inside = 1; shadow += inside; } Console.WriteLine(shadow);
    object boxed = 5; int unboxed = (int)boxed; Console.WriteLine(unboxed + 1); Console.WriteLine(boxed is int); Console.WriteLine(boxed is float); Console.WriteLine(boxed.Equals(5));
    object bf = 5f; Console.WriteLine((bf is float) + " " + (bf is int) + " " + bf); object bc = 'c'; Console.WriteLine((bc is char) + " " + (bc is string) + " " + (char)bc);
    Console.WriteLine(nameof(Main) + " " + nameof(dog.Hunger) + " " + default(int) + default(bool) + (default(string) == null));
    var anon = (1, "two"); Console.WriteLine(anon.Item1 + anon.Item2); (int min, int maxi) range = (3, 9); Console.WriteLine(range.min + range.maxi);
    var (x1, y1) = (7, 8); (x1, y1) = (y1, x1); Console.WriteLine(x1 + " " + y1);
  }
}
