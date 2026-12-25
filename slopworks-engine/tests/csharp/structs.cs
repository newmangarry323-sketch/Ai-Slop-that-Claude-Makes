using System;
using System.Collections.Generic;

struct Point {
  public int x, y;
  public Point(int x, int y) { this.x = x; this.y = y; }
  public void Move(int dx) { x += dx; }
  public Point Moved(int dx) { Point p = this; p.x += dx; return p; }
  public int Sum => x + y;
  public static Point Zero => new Point(0, 0);
  public static Point operator +(Point a, Point b) { return new Point(a.x + b.x, a.y + b.y); }
  public static bool operator ==(Point a, Point b) => a.x == b.x && a.y == b.y;
  public static bool operator !=(Point a, Point b) => !(a == b);
  public override bool Equals(object o) => o is Point p && this == p;
  public override int GetHashCode() => x * 31 + y;
  public override string ToString() => $"({x},{y})";
}
struct Line { public Point a, b; public string label; public float Length() { return MathF.Sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); } }
struct Pair { public int left; public string right; }
class Holder { public Point point; public Point Prop { get; set; } public Point[] many = new Point[3]; public Line line; public static Point shared = new Point(1, 1); }

class Program {
  static void Change(Point p) { p.x = 100; }
  static void ChangeRef(ref Point p) { p.x = 100; }
  static void Make(out Point p) { p = new Point(8, 9); }
  static Point Pass(Point p) { return p; }
  static Point field = new Point(1, 2);
  static Point GetField() { return field; }

  static void Main() {
    Point a = new Point(1, 2);
    Point b = a; b.x = 50; Console.WriteLine(a + " " + b);
    Change(a); Console.WriteLine(a); ChangeRef(ref a); Console.WriteLine(a); Make(out a); Console.WriteLine(a);
    a.Move(2); Console.WriteLine(a + " " + a.Moved(5) + " " + a + " " + a.Sum);

    Holder h = new Holder(); h.point.x = 5; Point copy = h.point; copy.x = 6; Console.WriteLine(h.point.x + " " + copy.x);
    h.Prop = copy; copy.y = 77; Console.WriteLine(h.Prop.y + " " + h.Prop); Point fromProp = h.Prop; fromProp.x = 1; Console.WriteLine(h.Prop.x);
    h.many[1].x = 3; h.many[1].Move(4); Point el = h.many[1]; el.x = 0; Console.WriteLine(h.many[1] + " " + h.many[0]);
    h.many[2] = h.many[1]; h.many[2].y = 9; Console.WriteLine(h.many[1] + " " + h.many[2]);
    h.line.a.x = 3; h.line.b.y = 4; Line l2 = h.line; l2.a.x = 30; l2.label = "copy"; Console.WriteLine(h.line.Length() + " " + l2.a.x + " " + h.line.a.x + " " + (h.line.label == null));
    Holder.shared.x++; Point sh = Holder.shared; sh.x = 9; Console.WriteLine(Holder.shared.x);

    List<Point> list = new List<Point>(); Point t = new Point(1, 1); list.Add(t); t.x = 2; list.Add(t); Point got = list[0]; got.x = 42; Console.WriteLine(list[0] + " " + list[1] + " " + got);
    list[0] = got; got.y = 43; Console.WriteLine(list[0]); foreach (Point p in list) { Point q = p; q.x = 0; } Console.WriteLine(list[1]); Console.WriteLine(list.Contains(new Point(2, 1)) + " " + list.IndexOf(new Point(42, 1)));
    Point[] arr = { new Point(1, 1), new Point(2, 2) }; foreach (var p in arr) { p.Moved(1); } Point[] arr2 = (Point[])arr.Clone(); arr2[0].x = 5; Console.WriteLine(arr[0] + " " + arr2[0]);

    Dictionary<Point, string> dict = new Dictionary<Point, string>(); dict[new Point(1, 2)] = "one-two"; dict[new Point(3, 4)] = "x"; Point key = new Point(1, 2); Console.WriteLine(dict[key] + " " + dict.ContainsKey(new Point(2, 1)) + " " + dict.Count);
    HashSet<Pair> pairs = new HashSet<Pair>(); pairs.Add(new Pair { left = 1, right = "a" }); pairs.Add(new Pair { left = 1, right = "a" }); pairs.Add(new Pair { left = 1, right = "b" }); Console.WriteLine(pairs.Count);
    Dictionary<string, Point> named = new Dictionary<string, Point> { { "a", a } }; a.x = -1; Console.WriteLine(named["a"].x); if (named.TryGetValue("zz", out Point missing)) Console.WriteLine("no"); Console.WriteLine(missing);

    Point ret = GetField(); ret.x = 1000; Console.WriteLine(field.x); Pass(field).Move(5); Console.WriteLine(field.x); field.Move(1); Console.WriteLine(field.x);
    Point d; d.x = 1; d.y = 2; Console.WriteLine(d.Sum); Console.WriteLine(default(Point) + " " + new Point() + " " + (d == new Point(1, 2)) + " " + (d != Point.Zero) + " " + d.Equals(new Point(1, 2)) + " " + (d + d));
    object box = d; d.x = 55; Console.WriteLine(((Point)box).x + " " + box + " " + box.Equals(new Point(1, 2)));

    Point? maybe = null; Console.WriteLine(maybe.HasValue + " " + (maybe == null) + " " + (maybe?.x ?? -1) + " " + maybe.GetValueOrDefault()); maybe = new Point(4, 5); Console.WriteLine(maybe.Value.x + " " + maybe.HasValue + " " + maybe);
    int? n = null; int? m = 5; Console.WriteLine((n + m == null) + " " + (m + 1) + " " + (n ?? 9) + " " + (n > 3) + " " + (m > 3) + " " + (m == 5) + " " + (n == null)); n = 3; Console.WriteLine(n.Value + m.Value); n++; Console.WriteLine(n); float? ff = m; Console.WriteLine(ff);
    Point w1 = new Point(1, 1), w2 = w1 = new Point(3, 3); w2.x = 0; Console.WriteLine(w1 + " " + w2); Func<Point> f = () => w1; Point viaLambda = f(); viaLambda.x = 99; Console.WriteLine(w1);
    Action capture = () => w1.x++; capture(); capture(); Console.WriteLine(w1.x); Point cond = w1.x > 1 ? w1 : w2; cond.x = 1234; Console.WriteLine(w1.x);
    (Point first, int second) tup = (w1, 5); tup.first.x = 0; Console.WriteLine(w1.x + " " + tup.first.x + " " + tup.second);
    Pair pr = new Pair { left = 4 }; Pair pr2 = pr; pr2.left++; Console.WriteLine(pr.left + " " + pr2.left + " " + pr.Equals(pr2) + " " + pr.Equals(new Pair { left = 4 }));
  }
}
