using System;
using System.Collections.Generic;

class Pool<T> where T : new() {
  public static int made; readonly Stack<T> free = new Stack<T>();
  public T Get() { if (free.Count > 0) return free.Pop(); made++; return new T(); }
  public void Put(T item) { free.Push(item); }
}
class Bullet { public int speed = 3; } class Rock { }
class Singleton<T> where T : class { public static T Instance; public static string Who() { return typeof(T).Name; } }
class Manager : Singleton<Manager> { public int score = 10; public Manager() { Instance = this; } }
class Audio : Singleton<Audio> { public Audio() { Instance = this; } }

class LinkedStack<T> {
  class Node { public T value; public Node next; public Node(T v, Node n) { value = v; next = n; } }
  Node head; public int Count { get; private set; }
  public void Push(T v) { head = new Node(v, head); Count++; }
  public T Pop() { if (head == null) throw new InvalidOperationException("empty"); T v = head.value; head = head.next; Count--; return v; }
  public T PeekOr(T other) => head == null ? other : head.value;
}
interface IState<T> { void Enter(T owner); string Id { get; } }
class Idle : IState<Actor> { public void Enter(Actor a) { a.log += "idle;"; } public string Id => "Idle"; }
class Run : IState<Actor> { public void Enter(Actor a) { a.log += "run;"; } public string Id => "Run"; }
class Actor { public string log = ""; IState<Actor> state; public void Go(IState<Actor> s) { state = s; state.Enter(this); } public string State => state.Id; }
class Card : IComparable<Card>, IEquatable<Card> { public int rank; public Card(int r) { rank = r; } public int CompareTo(Card o) => rank.CompareTo(o.rank); public bool Equals(Card o) => o != null && o.rank == rank; public override string ToString() => "C" + rank; }
class Grid<T> { readonly T[,] cells; public Grid(int w, int h, Func<int, int, T> make) { cells = new T[w, h]; for (int x = 0; x < w; x++) for (int y = 0; y < h; y++) cells[x, y] = make(x, y); } public T this[int x, int y] { get => cells[x, y]; set => cells[x, y] = value; } public int Width => cells.GetLength(0); }
class Event<T> { event Action<T> handlers; public void On(Action<T> h) => handlers += h; public void Fire(T v) => handlers?.Invoke(v); }
class Two<A, B> { public A a; public B b; public Two(A a, B b) { this.a = a; this.b = b; } public Two<B, A> Flip() => new Two<B, A>(b, a); }

class Program {
  static T Max<T>(T a, T b) where T : IComparable<T> { return a.CompareTo(b) > 0 ? a : b; }
  static void Swap<T>(ref T a, ref T b) { T t = a; a = b; b = t; }
  static T Def<T>() { return default(T); }
  static List<R> Map<T, R>(IEnumerable<T> src, Func<T, R> f) { var list = new List<R>(); foreach (T t in src) list.Add(f(t)); return list; }
  static string Name<T>(T x) { return typeof(T).Name + ":" + x; }
  static bool Same<T>(T a, T b) { return EqualityComparer<T>.Default.Equals(a, b); }
  static T Pick<T>(params T[] options) { return options[options.Length - 1]; }
  static bool IsA<T>(object o) => o is T;

  static void Main() {
    var bullets = new Pool<Bullet>(); var b1 = bullets.Get(); bullets.Put(b1); var b2 = bullets.Get(); var b3 = bullets.Get(); Console.WriteLine((b1 == b2) + " " + Pool<Bullet>.made + " " + Pool<Rock>.made + " " + b3.speed);
    new Manager(); new Audio(); Console.WriteLine(Manager.Instance.score + " " + Singleton<Manager>.Who() + " " + Singleton<Audio>.Who() + " " + (Audio.Instance != null) + " " + (Singleton<Rock>.Instance == null));
    var st = new LinkedStack<int>(); st.Push(1); st.Push(2); Console.WriteLine(st.Pop() + st.Count + " " + st.PeekOr(9)); st.Pop(); Console.WriteLine(st.PeekOr(9)); try { st.Pop(); } catch (InvalidOperationException e) { Console.WriteLine(e.Message); }
    var actor = new Actor(); actor.Go(new Idle()); actor.Go(new Run()); Console.WriteLine(actor.log + actor.State);
    Console.WriteLine(Max(3, 9) + " " + Max("a", "b") + " " + Max(2.5f, 1f) + " " + Max(new Card(3), new Card(8)) + " " + Max(1, 2.5));
    int x = 1, y = 2; Swap(ref x, ref y); string s1 = "p", s2 = "q"; Swap(ref s1, ref s2); Console.WriteLine(x + "" + y + s1 + s2);
    Console.WriteLine(Def<int>() + " " + Def<bool>() + " " + (Def<string>() == null) + " " + Def<float>() + " " + (Def<int?>() == null) + " " + Def<DayOfWeek>());
    Console.WriteLine(string.Join(",", Map(new[] { 1, 2, 3 }, n => n * 1.5f)) + " " + string.Join(",", Map(new List<string> { "a", "bb" }, w => w.Length)));
    Console.WriteLine(Name(5) + " " + Name("s") + " " + Name(2f) + " " + Name('c') + " " + Name(new Card(1)) + " " + Name(true));
    Console.WriteLine(Same(1, 1) + " " + Same("a", "b") + " " + Same(new Card(4), new Card(4)) + " " + Pick(1, 2, 3) + Pick("x", "y"));
    Console.WriteLine(IsA<int>(5) + " " + IsA<string>(5) + " " + IsA<Card>(new Card(1)) + " " + IsA<IComparable<Card>>(new Card(1)) + " " + IsA<float>(2f));
    var grid = new Grid<int>(3, 2, (i, j) => i * 10 + j); grid[2, 1] += 5; Console.WriteLine(grid[2, 1] + " " + grid[1, 0] + " " + grid.Width); var grid2 = new Grid<string>(1, 1, (i, j) => null); Console.WriteLine(grid2[0, 0] == null);
    var ev = new Event<int>(); int total = 0; ev.Fire(1); ev.On(v => total += v); ev.On(v => total += v * 10); ev.Fire(3); Console.WriteLine(total);
    var flipped = new Two<int, string>(1, "z").Flip(); Console.WriteLine(flipped.a + flipped.b); Two<int, Two<string, bool>> nested = new Two<int, Two<string, bool>>(1, new Two<string, bool>("in", true)); Console.WriteLine(nested.b.a + nested.b.b);
    List<Card> cards = new List<Card> { new Card(5), new Card(2), new Card(9) }; cards.Sort(); Console.WriteLine(string.Join(" ", cards) + " " + cards.Contains(new Card(9)) + " " + cards.IndexOf(new Card(5)));
  }
}
