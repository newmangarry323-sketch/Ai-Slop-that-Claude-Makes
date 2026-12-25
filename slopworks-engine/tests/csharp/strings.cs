using System;
using System.Collections.Generic;
using System.Text;

class Thing { public int id = 3; public override string ToString() { return "Thing#" + id; } }
class Plain { }

class Program {
  static void Main() {
    string s = "Hello, World";
    Console.WriteLine(s.Length + " " + s[0] + s[s.Length - 1]);
    Console.WriteLine(s.Substring(7) + "|" + s.Substring(0, 5));
    Console.WriteLine(s.IndexOf("World") + " " + s.IndexOf('o') + " " + s.LastIndexOf('o') + " " + s.IndexOf('o', 5) + " " + s.IndexOf("zzz"));
    Console.WriteLine(s.Replace("l", "L").Replace('o', '0'));
    Console.WriteLine(s.ToUpper() + s.ToLower());
    Console.WriteLine(s.Contains("World") + " " + s.StartsWith("Hell") + " " + s.EndsWith("x"));
    Console.WriteLine("  trim me ".Trim() + "|" + "  left".TrimStart() + "|" + "right  ".TrimEnd() + "|" + "xxhixx".Trim('x'));
    Console.WriteLine("7".PadLeft(3, '0') + "|" + "ab".PadRight(5) + "|" + "ab".PadLeft(5) + "|");
    Console.WriteLine(s.Insert(5, "!!").Remove(0, 2) + " " + s.Remove(5));
    foreach (string part in "a,b,,c".Split(',')) Console.Write("[" + part + "]");
    Console.WriteLine();
    foreach (string part in "a, b;c".Split(new char[] { ',', ';', ' ' }, StringSplitOptions.RemoveEmptyEntries)) Console.Write("[" + part + "]");
    Console.WriteLine();
    Console.WriteLine("one two  three".Split(' ').Length + " " + "a--b--c".Split("--").Length);
    Console.WriteLine(string.Join("-", new string[] { "x", "y", "z" }) + " " + string.Join(", ", new List<int> { 1, 2, 3 }) + " " + string.Join("/", 1, "b", 2.5f));
    int count = 0;
    foreach (char ch in s) if (char.IsLetter(ch)) count++;
    Console.WriteLine(count);

    // Joining things that aren't text.
    string nothing = null;
    Console.WriteLine("a" + nothing + "b" + null + 1 + 2 + 1.5f + true + 'c' + new Thing() + new Plain());
    Console.WriteLine(1 + 2 + "a" + 1 + 2);
    string add = "x"; add += 1; add += 'y'; add += 2.5; Console.WriteLine(add);
    Console.WriteLine(string.IsNullOrEmpty(nothing) + " " + string.IsNullOrEmpty("") + " " + string.IsNullOrWhiteSpace("  ") + " " + (nothing == null) + " " + (nothing + "" == ""));

    // Interpolation.
    int hp = 7; float ratio = 0.4567f; Thing thing = new Thing { id = 9 };
    Console.WriteLine($"hp={hp} ratio={ratio:F2} {thing} {{braces}} {(hp > 5 ? "ok" : "low")}");
    Console.WriteLine($"[{hp,5}] [{hp,-5}] [{ratio,8:0.0}] {hp:D3} {1234.5:N1}");
    Console.WriteLine($"{nothing}|{'c'}|{true}|{3.0f}|{hp * 2 + 1}");
    Console.WriteLine(string.Format("{0} of {1}: {0:00} {2:F1} {{x}}", 3, 10, 2.25));
    Console.WriteLine(string.Format("{0,4}|{0,-4}|", "ab"));
    Console.WriteLine("Total: {0} {1}", 5, "items");
    Console.WriteLine(@"C:\path ""quoted""" + " tab\tend \u0041 \\");
    Console.WriteLine($@"{hp}\n");
    Console.WriteLine("line1\nline2".Split('\n')[1]);

    // Comparing.
    Console.WriteLine(("a" == "a") + " " + ("a" != "b") + " " + "abc".Equals("abc") + " " + "ABC".Equals("abc", StringComparison.OrdinalIgnoreCase));
    Console.WriteLine(Math.Sign(string.Compare("apple", "banana")) + " " + Math.Sign("b".CompareTo("a")) + " " + string.CompareOrdinal("a", "a"));
    List<string> words = new List<string> { "pear", "Apple", "fig", "apple" };
    words.Sort();
    Console.WriteLine(string.Join(",", words));
    words.Sort(string.CompareOrdinal);
    Console.WriteLine(string.Join(",", words));

    // char helpers.
    Console.WriteLine(char.IsDigit('5') + " " + char.IsUpper('a') + " " + char.ToUpper('q') + " " + char.IsWhiteSpace(' ') + " " + char.IsLetterOrDigit('_') + " " + (char.ToLower('Q') == 'q'));
    Console.WriteLine('a'.ToString() + 'b' + " " + char.GetNumericValue('8'));
    char[] letters = "stressed".ToCharArray();
    Array.Reverse(letters);
    Console.WriteLine(new string(letters) + " " + new string('*', 5) + " " + letters.Length);
    string text = ""; for (char k = 'a'; k <= 'e'; k++) text += k; Console.WriteLine(text);

    // StringBuilder.
    StringBuilder sb = new StringBuilder();
    sb.Append("a").Append(1).Append('c').Append(2.5f).Append(true).AppendLine("!");
    sb.AppendFormat("{0}-{1}", 1, 2).Insert(0, ">>").Replace("a", "A");
    Console.WriteLine(sb.ToString() + " " + sb.Length);
    sb.Length = 3; Console.WriteLine(sb); sb.Clear(); Console.WriteLine(sb.Length);
    Console.WriteLine(string.Concat("a", "b", "c") + string.Empty + "end");
    Console.WriteLine("abc".IndexOfAny(new[] { 'c', 'b' }) + " " + "a.b.c".Split('.', 2)[1]);
    string multi = null; Console.WriteLine(multi?.Length ?? -1); Console.WriteLine((multi ?? "fallback").ToUpper());
    Console.WriteLine("abc"[1] == 'b' ? "same" : "different");
    Console.WriteLine("x".GetHashCode() == "x".GetHashCode());
    Console.WriteLine(new int[0] + " " + new List<int>() + " " + new Plain().GetType() + " " + typeof(int) + " " + typeof(string).Name + " " + 5.GetType().Name);
  }
}
