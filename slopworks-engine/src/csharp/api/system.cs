// The part of .NET's library that scripts can use. The compiler reads this file to
// know which types and members exist; the code behind it is in ../lib/*.ts.
//
//   [Prim("int")]     the type behind a C# keyword
//   [Via("str")]      members are plain functions in lib, with the object as first argument
//   [JS("Name")]      name of the function in lib, when it differs from the C# name
//   [Inline("$0.x")]  written straight into the output; $0 is the object, $1… the arguments
//   [Erased]          a generic method that doesn't need to know its types when running
//   [Ctor]            constructed in two steps, so scripts can inherit from it
using System.Collections;
using System.Collections.Generic;

namespace System {
  [Prim("object")] [Via("obj")] public class Object {
    public Object();
    public virtual string ToString();
    public virtual bool Equals(object other);
    public virtual int GetHashCode();
    public Type GetType();
    [Inline("($1 === $2)")] public static bool ReferenceEquals(object a, object b);
    [JS("Same")] public static bool Equals(object a, object b);
  }
  public abstract class ValueType { }

  [Via("cmp")] public interface IComparable { int CompareTo(object other); }
  [Via("cmp")] public interface IComparable<T> { int CompareTo(T other); }
  [Via("cmp")] public interface IEquatable<T> { bool Equals(T other); }
  [Via("cmp")] public interface IFormattable { string ToString(string format, IFormatProvider provider); }
  public interface IFormatProvider { }
  public interface IDisposable { void Dispose(); }
  public interface ICloneable { object Clone(); }

  [Prim("bool")] [Via("bool")] public struct Boolean : IComparable, IComparable<bool>, IEquatable<bool> {
    public static bool Parse(string text); public static bool TryParse(string text, out bool result);
    public string ToString(); public int CompareTo(bool other); public int CompareTo(object other); public bool Equals(bool other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("char")] [Via("char")] public struct Char : IComparable, IComparable<char>, IEquatable<char> {
    public const char MaxValue = '\uffff'; public const char MinValue = '\0';
    public static bool IsDigit(char c); public static bool IsLetter(char c); public static bool IsLetterOrDigit(char c); public static bool IsWhiteSpace(char c);
    public static bool IsUpper(char c); public static bool IsLower(char c); public static bool IsPunctuation(char c); public static bool IsNumber(char c); public static bool IsControl(char c); public static bool IsSymbol(char c);
    public static char ToUpper(char c); public static char ToLower(char c); [JS("ToUpper")] public static char ToUpperInvariant(char c); [JS("ToLower")] public static char ToLowerInvariant(char c);
    public static double GetNumericValue(char c); [JS("ToString")] public static string ToString(char c); public static char Parse(string text);
    public string ToString(); public int CompareTo(char other); public int CompareTo(object other); public bool Equals(char other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("int")] [Via("int")] public struct Int32 : IComparable, IComparable<int>, IEquatable<int>, IFormattable {
    public const int MaxValue = 2147483647; public const int MinValue = -2147483648;
    public static int Parse(string text); public static int Parse(string text, IFormatProvider provider); public static bool TryParse(string text, out int result);
    public string ToString(); public string ToString(string format); public string ToString(IFormatProvider provider); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(int other); public int CompareTo(object other); public bool Equals(int other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("uint")] [Via("uint")] public struct UInt32 : IComparable, IComparable<uint>, IEquatable<uint>, IFormattable {
    public const uint MaxValue = 4294967295; public const uint MinValue = 0;
    public static uint Parse(string text); public static bool TryParse(string text, out uint result);
    public string ToString(); public string ToString(string format); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(uint other); public int CompareTo(object other); public bool Equals(uint other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("long")] [Via("long")] public struct Int64 : IComparable, IComparable<long>, IEquatable<long>, IFormattable {
    public const long MaxValue = 9223372036854775807; public const long MinValue = -9223372036854775808;
    public static long Parse(string text); public static bool TryParse(string text, out long result);
    public string ToString(); public string ToString(string format); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(long other); public int CompareTo(object other); public bool Equals(long other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("ulong")] [Via("ulong")] public struct UInt64 : IComparable, IComparable<ulong>, IEquatable<ulong>, IFormattable {
    public const ulong MaxValue = 18446744073709551615; public const ulong MinValue = 0;
    public static ulong Parse(string text); public static bool TryParse(string text, out ulong result);
    public string ToString(); public string ToString(string format); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(ulong other); public int CompareTo(object other); public bool Equals(ulong other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("short")] [Via("short")] public struct Int16 : IComparable, IComparable<short>, IEquatable<short>, IFormattable {
    public const short MaxValue = 32767; public const short MinValue = -32768;
    public static short Parse(string text); public static bool TryParse(string text, out short result);
    public string ToString(); public string ToString(string format); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(short other); public int CompareTo(object other); public bool Equals(short other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("ushort")] [Via("ushort")] public struct UInt16 : IComparable, IComparable<ushort>, IEquatable<ushort>, IFormattable {
    public const ushort MaxValue = 65535; public const ushort MinValue = 0;
    public static ushort Parse(string text); public static bool TryParse(string text, out ushort result);
    public string ToString(); public string ToString(string format); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(ushort other); public int CompareTo(object other); public bool Equals(ushort other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("byte")] [Via("byte")] public struct Byte : IComparable, IComparable<byte>, IEquatable<byte>, IFormattable {
    public const byte MaxValue = 255; public const byte MinValue = 0;
    public static byte Parse(string text); public static bool TryParse(string text, out byte result);
    public string ToString(); public string ToString(string format); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(byte other); public int CompareTo(object other); public bool Equals(byte other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("sbyte")] [Via("sbyte")] public struct SByte : IComparable, IComparable<sbyte>, IEquatable<sbyte>, IFormattable {
    public const sbyte MaxValue = 127; public const sbyte MinValue = -128;
    public static sbyte Parse(string text); public static bool TryParse(string text, out sbyte result);
    public string ToString(); public string ToString(string format); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(sbyte other); public int CompareTo(object other); public bool Equals(sbyte other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("float")] [Via("float")] public struct Single : IComparable, IComparable<float>, IEquatable<float>, IFormattable {
    public const float MaxValue = 3.40282347E+38f; public const float MinValue = -3.40282347E+38f; public const float Epsilon = 1.401298E-45f;
    public const float PositiveInfinity = 1f / 0f; public const float NegativeInfinity = -1f / 0f; public const float NaN = 0f / 0f;
    public static bool IsNaN(float f); public static bool IsInfinity(float f); public static bool IsPositiveInfinity(float f); public static bool IsNegativeInfinity(float f); public static bool IsFinite(float f);
    public static float Parse(string text); public static float Parse(string text, IFormatProvider provider); public static bool TryParse(string text, out float result);
    [JS("TryParseStyle")] public static bool TryParse(string text, System.Globalization.NumberStyles style, IFormatProvider provider, out float result);
    public string ToString(); public string ToString(string format); public string ToString(IFormatProvider provider); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(float other); public int CompareTo(object other); public bool Equals(float other); public bool Equals(object other); public int GetHashCode();
  }
  [Prim("double")] [Via("double")] public struct Double : IComparable, IComparable<double>, IEquatable<double>, IFormattable {
    public const double MaxValue = 1.7976931348623157E+308; public const double MinValue = -1.7976931348623157E+308; public const double Epsilon = 5E-324;
    public const double PositiveInfinity = 1.0 / 0.0; public const double NegativeInfinity = -1.0 / 0.0; public const double NaN = 0.0 / 0.0;
    public static bool IsNaN(double d); public static bool IsInfinity(double d); public static bool IsPositiveInfinity(double d); public static bool IsNegativeInfinity(double d); public static bool IsFinite(double d);
    public static double Parse(string text); public static double Parse(string text, IFormatProvider provider); public static bool TryParse(string text, out double result);
    public string ToString(); public string ToString(string format); public string ToString(IFormatProvider provider); public string ToString(string format, IFormatProvider provider);
    public int CompareTo(double other); public int CompareTo(object other); public bool Equals(double other); public bool Equals(object other); public int GetHashCode();
  }

  public enum StringSplitOptions { None = 0, RemoveEmptyEntries = 1, TrimEntries = 2 }
  public enum StringComparison { CurrentCulture, CurrentCultureIgnoreCase, InvariantCulture, InvariantCultureIgnoreCase, Ordinal, OrdinalIgnoreCase }

  /// <summary>Text. A string never changes: methods return a new one.</summary>
  [Prim("string")] [Via("str")] public sealed class String : IComparable, IComparable<string>, IEquatable<string>, IEnumerable<char>, ICloneable {
    public const string Empty = "";
    [JS("Repeat")] public String(char c, int count); [JS("FromChars")] public String(char[] chars); [JS("FromChars")] public String(char[] chars, int start, int length);
    /// <summary>Number of characters.</summary>
    [Inline("$0.length")] public int Length { get; }
    [JS("At")] public char this[int index] { get; }
    public string Substring(int startIndex); public string Substring(int startIndex, int length);
    public int IndexOf(string value); public int IndexOf(string value, int startIndex); public int IndexOf(string value, StringComparison comparison); [JS("IndexOfChar")] public int IndexOf(char value); [JS("IndexOfChar")] public int IndexOf(char value, int startIndex);
    public int LastIndexOf(string value); [JS("LastIndexOfChar")] public int LastIndexOf(char value); public int IndexOfAny(char[] anyOf);
    public bool Contains(string value); public bool Contains(string value, StringComparison comparison); [JS("ContainsChar")] public bool Contains(char value);
    public bool StartsWith(string value); public bool StartsWith(string value, StringComparison comparison); [JS("StartsWithChar")] public bool StartsWith(char value);
    public bool EndsWith(string value); public bool EndsWith(string value, StringComparison comparison); [JS("EndsWithChar")] public bool EndsWith(char value);
    public string Replace(string oldValue, string newValue); [JS("ReplaceChar")] public string Replace(char oldChar, char newChar);
    public string ToUpper(); public string ToLower(); [JS("ToUpper")] public string ToUpperInvariant(); [JS("ToLower")] public string ToLowerInvariant();
    public string Trim(); public string TrimStart(); public string TrimEnd(); public string Trim(params char[] chars); public string TrimStart(params char[] chars); public string TrimEnd(params char[] chars);
    public string PadLeft(int width); public string PadLeft(int width, char fill); public string PadRight(int width); public string PadRight(int width, char fill);
    public string Insert(int index, string value); public string Remove(int startIndex); public string Remove(int startIndex, int count);
    [JS("SplitChars")] public string[] Split(params char[] separators); [JS("SplitChar")] public string[] Split(char separator, StringSplitOptions options = StringSplitOptions.None); [JS("SplitCount")] public string[] Split(char separator, int count, StringSplitOptions options = StringSplitOptions.None); [JS("SplitChars")] public string[] Split(char[] separators, StringSplitOptions options);
    [JS("SplitText")] public string[] Split(string separator, StringSplitOptions options = StringSplitOptions.None); [JS("SplitTexts")] public string[] Split(string[] separators, StringSplitOptions options);
    public char[] ToCharArray(); public object Clone();
    public int CompareTo(string other); public int CompareTo(object other); public bool Equals(string other); public bool Equals(object other); public bool Equals(string other, StringComparison comparison); public int GetHashCode(); public string ToString(); [JS("Chars")] public IEnumerator<char> GetEnumerator();
    public static bool IsNullOrEmpty(string text); public static bool IsNullOrWhiteSpace(string text);
    public static string Join(string separator, params string[] values); [JS("JoinItems")] [Boxes] public static string Join<T>(string separator, IEnumerable<T> values); [JS("Join")] public static string Join(string separator, params object[] values); [JS("JoinChar")] public static string Join(char separator, params string[] values); [JS("JoinCharItems")] public static string Join<T>(char separator, IEnumerable<T> values);
    [JS("Concat")] public static string Concat(params string[] values); [JS("Concat")] public static string Concat(params object[] values); [JS("ConcatItems")] public static string Concat<T>(IEnumerable<T> values);
    public static string Format(string format, params object[] args); [JS("FormatWith")] public static string Format(IFormatProvider provider, string format, params object[] args);
    public static int Compare(string a, string b); [JS("CompareCase")] public static int Compare(string a, string b, bool ignoreCase); [JS("CompareHow")] public static int Compare(string a, string b, StringComparison comparison); [JS("Compare")] public static int CompareOrdinal(string a, string b);
    [JS("Same")] public static bool Equals(string a, string b); [JS("SameHow")] public static bool Equals(string a, string b, StringComparison comparison);
  }

  [Via("arr")] public abstract class Array : IEnumerable, ICollection, IList, ICloneable {
    [Inline("$0.length")] public int Length { get; } public int Rank { get; } [JS("Length")] public int Count { get; }
    public int GetLength(int dimension); public int GetUpperBound(int dimension); public int GetLowerBound(int dimension); public object Clone(); public void CopyTo(Array target, int index); [JS("GetBoxed")] public object GetValue(int index); [JS("SetBoxed")] public void SetValue(object value, int index); [JS("Walk")] public IEnumerator GetEnumerator();
    [Erased] public static void Sort<T>(T[] array); [Erased] [JS("SortBy")] public static void Sort<T>(T[] array, Comparison<T> comparison); [Erased] [JS("SortWith")] public static void Sort<T>(T[] array, IComparer<T> comparer); [Erased] [JS("SortPart")] public static void Sort<T>(T[] array, int index, int length); [Erased] [JS("SortPairs")] public static void Sort<K, V>(K[] keys, V[] items);
    public static void Reverse(Array array); [JS("ReversePart")] public static void Reverse(Array array, int index, int length);
    [Erased] public static int IndexOf<T>(T[] array, T value); [Erased] public static int IndexOf<T>(T[] array, T value, int start); [Erased] public static int LastIndexOf<T>(T[] array, T value); [Erased] public static int BinarySearch<T>(T[] array, T value);
    public static void Copy(Array source, Array target, int length); [JS("CopyPart")] public static void Copy(Array source, int sourceIndex, Array target, int targetIndex, int length);
    public static void Clear(Array array); public static void Clear(Array array, int index, int length); public static void Resize<T>(ref T[] array, int size); [Erased] public static void Fill<T>(T[] array, T value); [Erased] public static void Fill<T>(T[] array, T value, int start, int count);
    public static T Find<T>(T[] array, Predicate<T> match); public static T FindLast<T>(T[] array, Predicate<T> match); [Erased] public static int FindIndex<T>(T[] array, Predicate<T> match); public static T[] FindAll<T>(T[] array, Predicate<T> match); [Erased] public static bool Exists<T>(T[] array, Predicate<T> match); [Erased] public static bool TrueForAll<T>(T[] array, Predicate<T> match);
    public static R[] ConvertAll<T, R>(T[] array, Converter<T, R> converter); [Erased] public static void ForEach<T>(T[] array, Action<T> action); public static T[] Empty<T>();
  }

  [Via("enm")] public abstract class Enum : ValueType, IComparable, IFormattable {
    public string ToString(); public string ToString(string format); public string ToString(string format, IFormatProvider provider); public bool HasFlag(Enum flag); public int CompareTo(object other); public bool Equals(object other); public int GetHashCode();
    [JS("ParseType")] public static object Parse(Type type, string name); [JS("ParseType")] public static object Parse(Type type, string name, bool ignoreCase); public static T Parse<T>(string name); public static T Parse<T>(string name, bool ignoreCase);
    public static bool TryParse<T>(string name, out T result); [JS("TryParseCase")] public static bool TryParse<T>(string name, bool ignoreCase, out T result);
    [JS("ValuesOf")] public static Array GetValues(Type type); public static T[] GetValues<T>(); [JS("NamesOf")] public static string[] GetNames(Type type); public static string[] GetNames<T>(); public static string GetName(Type type, object value); public static bool IsDefined(Type type, object value);
  }
  [AttributeUsage] public class FlagsAttribute : Attribute { } public class SerializableAttribute : Attribute { } public class NonSerializedAttribute : Attribute { } public class ObsoleteAttribute : Attribute { public ObsoleteAttribute(); public ObsoleteAttribute(string message); public ObsoleteAttribute(string message, bool error); }
  public abstract class Attribute { } public class AttributeUsageAttribute : Attribute { public AttributeUsageAttribute(); }

  public sealed class Type { public string Name { get; } public string FullName { get; } public Type BaseType { get; } public bool IsEnum { get; } public bool IsSubclassOf(Type other); public bool IsAssignableFrom(Type other); public bool IsInstanceOfType(object o); public string ToString(); }
  [Via("fn")] public abstract class Delegate { public Delegate[] GetInvocationList(); [JS("Same")] public bool Equals(object other); public static Delegate Combine(Delegate a, Delegate b); public static Delegate Remove(Delegate a, Delegate b); }
  public abstract class MulticastDelegate : Delegate { }

  public delegate void Action(); public delegate void Action<T>(T obj); public delegate void Action<T1, T2>(T1 arg1, T2 arg2); public delegate void Action<T1, T2, T3>(T1 arg1, T2 arg2, T3 arg3); public delegate void Action<T1, T2, T3, T4>(T1 arg1, T2 arg2, T3 arg3, T4 arg4); public delegate void Action<T1, T2, T3, T4, T5>(T1 arg1, T2 arg2, T3 arg3, T4 arg4, T5 arg5); public delegate void Action<T1, T2, T3, T4, T5, T6>(T1 arg1, T2 arg2, T3 arg3, T4 arg4, T5 arg5, T6 arg6);
  public delegate R Func<R>(); public delegate R Func<T, R>(T arg); public delegate R Func<T1, T2, R>(T1 arg1, T2 arg2); public delegate R Func<T1, T2, T3, R>(T1 arg1, T2 arg2, T3 arg3); public delegate R Func<T1, T2, T3, T4, R>(T1 arg1, T2 arg2, T3 arg3, T4 arg4); public delegate R Func<T1, T2, T3, T4, T5, R>(T1 arg1, T2 arg2, T3 arg3, T4 arg4, T5 arg5); public delegate R Func<T1, T2, T3, T4, T5, T6, R>(T1 arg1, T2 arg2, T3 arg3, T4 arg4, T5 arg5, T6 arg6);
  public delegate bool Predicate<T>(T obj); public delegate int Comparison<T>(T a, T b); public delegate R Converter<T, R>(T input); public delegate void EventHandler(object sender, EventArgs e); public delegate void EventHandler<T>(object sender, T e);
  public class EventArgs { public EventArgs(); public static readonly EventArgs Empty; }

  public static class Console {
    public static void WriteLine(); public static void WriteLine(string text); public static void WriteLine(object value); [JS("WriteLineFormat")] public static void WriteLine(string format, params object[] args); [JS("WriteLineChars")] public static void WriteLine(char[] text); [JS("WriteLine_bool")] public static void WriteLine(bool value); [JS("WriteLine_char")] public static void WriteLine(char value); [JS("WriteLine_int")] public static void WriteLine(int value); [JS("WriteLine_uint")] public static void WriteLine(uint value); [JS("WriteLine_long")] public static void WriteLine(long value); [JS("WriteLine_ulong")] public static void WriteLine(ulong value); [JS("WriteLine_float")] public static void WriteLine(float value); [JS("WriteLine_double")] public static void WriteLine(double value);
    public static void Write(string text); public static void Write(object value); [JS("WriteFormat")] public static void Write(string format, params object[] args); [JS("Write_bool")] public static void Write(bool value); [JS("Write_char")] public static void Write(char value); [JS("Write_int")] public static void Write(int value); [JS("Write_uint")] public static void Write(uint value); [JS("Write_long")] public static void Write(long value); [JS("Write_ulong")] public static void Write(ulong value); [JS("Write_float")] public static void Write(float value); [JS("Write_double")] public static void Write(double value);
  }

  public static class Math {
    public const double PI = 3.14159265358979323846; public const double E = 2.7182818284590452354;
    [Inline("$M.abs($1)")] public static int Abs(int x); [Inline("$M.abs($1)")] public static long Abs(long x); [Inline("$M.abs($1)")] public static float Abs(float x); [Inline("$M.abs($1)")] public static double Abs(double x);
    [Inline("$M.max($1,$2)")] public static int Max(int a, int b); [Inline("$M.max($1,$2)")] public static uint Max(uint a, uint b); [Inline("$M.max($1,$2)")] public static long Max(long a, long b); [Inline("$M.max($1,$2)")] public static float Max(float a, float b); [Inline("$M.max($1,$2)")] public static double Max(double a, double b);
    [Inline("$M.min($1,$2)")] public static int Min(int a, int b); [Inline("$M.min($1,$2)")] public static uint Min(uint a, uint b); [Inline("$M.min($1,$2)")] public static long Min(long a, long b); [Inline("$M.min($1,$2)")] public static float Min(float a, float b); [Inline("$M.min($1,$2)")] public static double Min(double a, double b);
    public static int Clamp(int x, int min, int max); public static float Clamp(float x, float min, float max); public static double Clamp(double x, double min, double max);
    [Inline("$M.sqrt($1)")] public static double Sqrt(double x); [Inline("$M.cbrt($1)")] public static double Cbrt(double x); [Inline("$M.pow($1,$2)")] public static double Pow(double x, double y); [Inline("$M.exp($1)")] public static double Exp(double x); public static double Log(double x); public static double Log(double x, double b); [Inline("$M.log10($1)")] public static double Log10(double x); [Inline("$M.log2($1)")] public static double Log2(double x);
    [Inline("$M.sin($1)")] public static double Sin(double x); [Inline("$M.cos($1)")] public static double Cos(double x); [Inline("$M.tan($1)")] public static double Tan(double x); [Inline("$M.asin($1)")] public static double Asin(double x); [Inline("$M.acos($1)")] public static double Acos(double x); [Inline("$M.atan($1)")] public static double Atan(double x); [Inline("$M.atan2($1,$2)")] public static double Atan2(double y, double x);
    [Inline("$M.floor($1)")] public static double Floor(double x); [Inline("$M.ceil($1)")] public static double Ceiling(double x); [Inline("$M.trunc($1)")] public static double Truncate(double x); public static double Round(double x); public static double Round(double x, int digits); [JS("RoundHow")] public static double Round(double x, MidpointRounding mode); [JS("RoundHow2")] public static double Round(double x, int digits, MidpointRounding mode);
    public static int Sign(int x); public static int Sign(float x); public static int Sign(double x); public static int DivRem(int a, int b, out int rest);
  }
  public static class MathF {
    public const float PI = 3.14159265f; public const float E = 2.71828183f;
    [Inline("$M.abs($1)")] public static float Abs(float x); [Inline("$M.max($1,$2)")] public static float Max(float a, float b); [Inline("$M.min($1,$2)")] public static float Min(float a, float b); [Inline("$M.sqrt($1)")] public static float Sqrt(float x); [Inline("$M.pow($1,$2)")] public static float Pow(float x, float y); [Inline("$M.exp($1)")] public static float Exp(float x); [Inline("$M.log($1)")] public static float Log(float x);
    [Inline("$M.sin($1)")] public static float Sin(float x); [Inline("$M.cos($1)")] public static float Cos(float x); [Inline("$M.tan($1)")] public static float Tan(float x); [Inline("$M.asin($1)")] public static float Asin(float x); [Inline("$M.acos($1)")] public static float Acos(float x); [Inline("$M.atan($1)")] public static float Atan(float x); [Inline("$M.atan2($1,$2)")] public static float Atan2(float y, float x);
    [Inline("$M.floor($1)")] public static float Floor(float x); [Inline("$M.ceil($1)")] public static float Ceiling(float x); [Inline("$M.trunc($1)")] public static float Truncate(float x); public static float Round(float x); public static float Round(float x, int digits); public static int Sign(float x);
  }
  public enum MidpointRounding { ToEven, AwayFromZero }
  public class Random { public Random(); public Random(int seed); public int Next(); [JS("NextBelow")] public int Next(int max); [JS("NextBetween")] public int Next(int min, int max); public double NextDouble(); public float NextSingle(); }
  public static class Convert { [JS("Int")] public static int ToInt32(string text); [JS("Int")] public static int ToInt32(double x); [JS("Int")] public static int ToInt32(bool x); [JS("CharInt")] public static int ToInt32(char x); [JS("Int")] public static int ToInt32(object x); [JS("Num")] public static float ToSingle(string text); [JS("Num")] public static float ToSingle(object x); [JS("Num")] public static float ToSingle(double x); [JS("Num")] public static double ToDouble(string text); [JS("Num")] public static double ToDouble(object x); [JS("Bool")] public static bool ToBoolean(int x); [JS("Bool")] public static bool ToBoolean(string text); [JS("Text")] public static string ToString(object x); [JS("Radix")] public static string ToString(int x, int radix); [JS("FromRadix")] public static int ToInt32(string text, int radix); [JS("Byte")] public static byte ToByte(double x); [JS("Char")] public static char ToChar(int x); }
  public static class Environment { public const string NewLine = "\n"; public static int TickCount { get; } }
  public static class GC { public static void Collect(); }
  public struct Guid { public static Guid NewGuid(); public string ToString(); }
  public enum DayOfWeek { Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday }
  public struct DateTime { public DateTime(int year, int month, int day); public DateTime(int year, int month, int day, int hour, int minute, int second); public static DateTime Now { get; } public static DateTime UtcNow { get; } public static DateTime Today { get; } public int Year { get; } public int Month { get; } public int Day { get; } public int Hour { get; } public int Minute { get; } public int Second { get; } public int Millisecond { get; } public DayOfWeek DayOfWeek { get; } public DateTime AddDays(double days); public DateTime AddHours(double hours); public DateTime AddSeconds(double seconds); public static TimeSpan operator -(DateTime a, DateTime b); public static bool operator <(DateTime a, DateTime b); public static bool operator >(DateTime a, DateTime b); public string ToString(); public string ToString(string format); }
  public struct TimeSpan { public TimeSpan(int hours, int minutes, int seconds); public static TimeSpan FromSeconds(double seconds); public static TimeSpan FromMinutes(double minutes); public static TimeSpan FromHours(double hours); public static TimeSpan FromMilliseconds(double ms); public double TotalSeconds { get; } public double TotalMinutes { get; } public double TotalHours { get; } public double TotalDays { get; } public double TotalMilliseconds { get; } public int Days { get; } public int Hours { get; } public int Minutes { get; } public int Seconds { get; } public int Milliseconds { get; } public string ToString(); public string ToString(string format); }

  /// <summary>Something went wrong. Throw one with <c>throw new Exception("what happened")</c>.</summary>
  [Ctor] public class Exception { public Exception(); public Exception(string message); public Exception(string message, Exception inner); public virtual string Message { get; } public Exception InnerException { get; } public virtual string StackTrace { get; } public override string ToString(); }
  [Ctor] public class SystemException : Exception { public SystemException(); public SystemException(string message); public SystemException(string message, Exception inner); }
  [Ctor] public class ApplicationException : Exception { public ApplicationException(); public ApplicationException(string message); }
  [Ctor] public class ArgumentException : SystemException { public ArgumentException(); public ArgumentException(string message); public ArgumentException(string message, string paramName); public string ParamName { get; } }
  [Ctor] public class ArgumentNullException : ArgumentException { public ArgumentNullException(); public ArgumentNullException(string paramName); public ArgumentNullException(string paramName, string message); }
  [Ctor] public class ArgumentOutOfRangeException : ArgumentException { public ArgumentOutOfRangeException(); public ArgumentOutOfRangeException(string paramName); public ArgumentOutOfRangeException(string paramName, string message); }
  [Ctor] public class InvalidOperationException : SystemException { public InvalidOperationException(); public InvalidOperationException(string message); public InvalidOperationException(string message, Exception inner); }
  [Ctor] public class NotImplementedException : SystemException { public NotImplementedException(); public NotImplementedException(string message); }
  [Ctor] public class NotSupportedException : SystemException { public NotSupportedException(); public NotSupportedException(string message); }
  [Ctor] public class NullReferenceException : SystemException { public NullReferenceException(); public NullReferenceException(string message); }
  [Ctor] public class IndexOutOfRangeException : SystemException { public IndexOutOfRangeException(); public IndexOutOfRangeException(string message); }
  [Ctor] public class InvalidCastException : SystemException { public InvalidCastException(); public InvalidCastException(string message); }
  [Ctor] public class FormatException : SystemException { public FormatException(); public FormatException(string message); }
  [Ctor] public class ArithmeticException : SystemException { public ArithmeticException(); public ArithmeticException(string message); }
  [Ctor] public class DivideByZeroException : ArithmeticException { public DivideByZeroException(); public DivideByZeroException(string message); }
  [Ctor] public class OverflowException : ArithmeticException { public OverflowException(); public OverflowException(string message); }
  [Ctor] public class TimeoutException : SystemException { public TimeoutException(); public TimeoutException(string message); }
}
namespace System.Globalization {
  public class CultureInfo : IFormatProvider { public static CultureInfo InvariantCulture { get; } public static CultureInfo CurrentCulture { get; } }
  public enum NumberStyles { None = 0, Integer = 7, Number = 111, Float = 167, Any = 511 }
}
namespace System.Diagnostics {
  public class Stopwatch { public Stopwatch(); public static Stopwatch StartNew(); public void Start(); public void Stop(); public void Reset(); public void Restart(); public long ElapsedMilliseconds { get; } public TimeSpan Elapsed { get; } public bool IsRunning { get; } }
}
namespace System.Text {
  /// <summary>Builds long text piece by piece, faster than adding strings.</summary>
  public class StringBuilder {
    public StringBuilder(); public StringBuilder(string text); [JS("$sized")] public StringBuilder(int capacity); public int Length { get; set; } [JS("AppendText")] public StringBuilder Append(string text); [JS("AppendCode")] public StringBuilder Append(char c); public StringBuilder Append(object value); [JS("AppendRepeat")] public StringBuilder Append(char c, int count);
    public StringBuilder AppendLine(); public StringBuilder AppendLine(string text); public StringBuilder AppendFormat(string format, params object[] args); public StringBuilder Insert(int index, object value); public StringBuilder Remove(int index, int count); public StringBuilder Replace(string from, string to); public StringBuilder Clear(); public string ToString(); public char this[int index] { get; set; }
  }
}
namespace System.Collections {
  [Via("coll")] public interface IEnumerable { IEnumerator GetEnumerator(); }
  public interface IEnumerator { object Current { get; } bool MoveNext(); void Reset(); }
  [Via("coll")] public interface ICollection : IEnumerable { int Count { get; } }
  [Via("coll")] public interface IList : ICollection { [JS("GetBoxed")] object this[int index] { get; set; } }
}
namespace System.Collections.Generic {
  [Via("coll")] public interface IEnumerable<T> : IEnumerable { IEnumerator<T> GetEnumerator(); }
  public interface IEnumerator<T> : IEnumerator, IDisposable { T Current { get; } }
  [Via("coll")] public interface ICollection<T> : IEnumerable<T> { int Count { get; } void Add(T item); bool Remove(T item); bool Contains(T item); void Clear(); void CopyTo(T[] array, int index); }
  [Via("coll")] public interface IReadOnlyCollection<T> : IEnumerable<T> { int Count { get; } }
  [Via("coll")] public interface IList<T> : ICollection<T> { [JS("Item")] T this[int index] { get; set; } int IndexOf(T item); void Insert(int index, T item); void RemoveAt(int index); }
  [Via("coll")] public interface IReadOnlyList<T> : IReadOnlyCollection<T> { [JS("Item")] T this[int index] { get; } }
  public interface IDictionary<K, V> : IEnumerable<KeyValuePair<K, V>> { int Count { get; } V this[K key] { get; set; } bool ContainsKey(K key); bool TryGetValue(K key, out V value); void Add(K key, V value); bool Remove(K key); void Clear(); IEnumerable<K> Keys { get; } IEnumerable<V> Values { get; } }
  public interface IReadOnlyDictionary<K, V> : IEnumerable<KeyValuePair<K, V>> { int Count { get; } V this[K key] { get; } bool ContainsKey(K key); bool TryGetValue(K key, out V value); IEnumerable<K> Keys { get; } IEnumerable<V> Values { get; } }
  public interface ISet<T> : ICollection<T> { bool Add(T item); }
  public interface IComparer<T> { int Compare(T a, T b); } public interface IEqualityComparer<T> { bool Equals(T a, T b); int GetHashCode(T x); }
  public abstract class Comparer<T> : IComparer<T> { public static Comparer<T> Default { get; } public int Compare(T a, T b); public static Comparer<T> Create(Comparison<T> comparison); }
  public abstract class EqualityComparer<T> : IEqualityComparer<T> { public static EqualityComparer<T> Default { get; } public bool Equals(T a, T b); public int GetHashCode(T x); }

  /// <summary>A growing list. Get items with <c>list[0]</c>, count them with <c>list.Count</c>.</summary>
  public class List<T> : IList<T>, IReadOnlyList<T>, IList {
    public List(); [JS("$sized")] public List(int capacity); public List(IEnumerable<T> items);
    /// <summary>How many items are in the list.</summary>
    [Inline("$0._a.length")] public int Count { get; } public int Capacity { get; set; } public T this[int index] { get; set; }
    /// <summary>Adds an item at the end.</summary>
    public void Add(T item); public void AddRange(IEnumerable<T> items); public void Insert(int index, T item); public void InsertRange(int index, IEnumerable<T> items);
    /// <summary>Removes the first item equal to this one. Returns whether there was one.</summary>
    public bool Remove(T item); public void RemoveAt(int index); public void RemoveRange(int index, int count); public int RemoveAll(Predicate<T> match); public void Clear();
    public bool Contains(T item); public int IndexOf(T item); public int IndexOf(T item, int start); public int LastIndexOf(T item);
    public T Find(Predicate<T> match); public T FindLast(Predicate<T> match); public int FindIndex(Predicate<T> match); public int FindLastIndex(Predicate<T> match); public List<T> FindAll(Predicate<T> match); public bool Exists(Predicate<T> match); public bool TrueForAll(Predicate<T> match);
    public void Sort(); [JS("SortBy")] public void Sort(Comparison<T> comparison); [JS("SortWith")] public void Sort(IComparer<T> comparer); public void Reverse(); public int BinarySearch(T item);
    public void ForEach(Action<T> action); public List<T> GetRange(int index, int count); public T[] ToArray(); public void CopyTo(T[] array); public void CopyTo(T[] array, int index); public List<R> ConvertAll<R>(Converter<T, R> converter); public void TrimExcess(); public IEnumerator<T> GetEnumerator(); public IReadOnlyList<T> AsReadOnly();
  }
  public struct KeyValuePair<K, V> { public KeyValuePair(K key, V value); public K Key { get; } public V Value { get; } public string ToString(); public void Deconstruct(out K key, out V value); }
  /// <summary>Looks values up by key: <c>ages["ann"]</c>.</summary>
  public class Dictionary<K, V> : IDictionary<K, V>, IReadOnlyDictionary<K, V>, ICollection {
    public Dictionary(); [JS("$sized")] public Dictionary(int capacity); [JS("$copy")] public Dictionary(IDictionary<K, V> other); [JS("$with")] public Dictionary(IEqualityComparer<K> comparer);
    public int Count { get; } public V this[K key] { get; set; } public KeyCollection Keys { get; } public ValueCollection Values { get; }
    public void Add(K key, V value); public bool TryAdd(K key, V value); public bool ContainsKey(K key); public bool ContainsValue(V value); [JS("TryGetValue")] public bool TryGetValue(K key, out V value); public bool Remove(K key); [JS("RemoveGet")] public bool Remove(K key, out V value); public void Clear(); public V GetValueOrDefault(K key); [JS("GetValueOr")] public V GetValueOrDefault(K key, V other); public IEnumerator<KeyValuePair<K, V>> GetEnumerator();
    public class KeyCollection : ICollection<K>, IReadOnlyCollection<K> { public int Count { get; } public IEnumerator<K> GetEnumerator(); public void CopyTo(K[] array, int index); public bool Contains(K key); } public class ValueCollection : ICollection<V>, IReadOnlyCollection<V> { public int Count { get; } public IEnumerator<V> GetEnumerator(); public void CopyTo(V[] array, int index); }
  }
  public class SortedDictionary<K, V> : Dictionary<K, V> { public SortedDictionary(); } public class SortedList<K, V> : Dictionary<K, V> { public SortedList(); }
  /// <summary>A bag of different things: adding the same one twice keeps one.</summary>
  public class HashSet<T> : ISet<T>, IReadOnlyCollection<T> { public HashSet(); [JS("$from")] public HashSet(IEnumerable<T> items); public int Count { get; } public bool Add(T item); public bool Remove(T item); public bool Contains(T item); public void Clear(); public void UnionWith(IEnumerable<T> other); public void IntersectWith(IEnumerable<T> other); public void ExceptWith(IEnumerable<T> other); public bool Overlaps(IEnumerable<T> other); public bool IsSubsetOf(IEnumerable<T> other); public bool IsSupersetOf(IEnumerable<T> other); public bool SetEquals(IEnumerable<T> other); public int RemoveWhere(Predicate<T> match); public void CopyTo(T[] array); public void CopyTo(T[] array, int index); public IEnumerator<T> GetEnumerator(); }
  public class SortedSet<T> : HashSet<T> { public SortedSet(); public T Min { get; } public T Max { get; } }
  /// <summary>First in, first out.</summary>
  public class Queue<T> : IReadOnlyCollection<T> { public Queue(); [JS("$from")] public Queue(IEnumerable<T> items); [JS("$sized")] public Queue(int capacity); public int Count { get; } public void Enqueue(T item); public T Dequeue(); public T Peek(); public bool TryDequeue(out T item); public bool TryPeek(out T item); public bool Contains(T item); public void Clear(); public T[] ToArray(); public IEnumerator<T> GetEnumerator(); }
  /// <summary>Last in, first out.</summary>
  public class Stack<T> : IReadOnlyCollection<T> { public Stack(); [JS("$from")] public Stack(IEnumerable<T> items); [JS("$sized")] public Stack(int capacity); public int Count { get; } public void Push(T item); public T Pop(); public T Peek(); public bool TryPop(out T item); public bool TryPeek(out T item); public bool Contains(T item); public void Clear(); public T[] ToArray(); public IEnumerator<T> GetEnumerator(); }
  public class PriorityQueue<T, P> { public PriorityQueue(); public int Count { get; } public void Enqueue(T item, P priority); public T Dequeue(); public T Peek(); public bool TryDequeue(out T item, out P priority); public void Clear(); }
  public class LinkedListNode<T> { public LinkedListNode(T value); public T Value { get; set; } public LinkedListNode<T> Next { get; } public LinkedListNode<T> Previous { get; } }
  public class LinkedList<T> : ICollection<T>, IReadOnlyCollection<T> { public LinkedList(); public int Count { get; } public LinkedListNode<T> First { get; } public LinkedListNode<T> Last { get; } public LinkedListNode<T> AddFirst(T value); public LinkedListNode<T> AddLast(T value); public LinkedListNode<T> AddAfter(LinkedListNode<T> node, T value); public LinkedListNode<T> AddBefore(LinkedListNode<T> node, T value); public bool Remove(T value); [JS("RemoveNode")] public void Remove(LinkedListNode<T> node); public void RemoveFirst(); public void RemoveLast(); public LinkedListNode<T> Find(T value); public bool Contains(T value); public void Clear(); public IEnumerator<T> GetEnumerator(); }
  public class KeyNotFoundException : SystemException { public KeyNotFoundException(); public KeyNotFoundException(string message); }
}
namespace System.Linq {
  public interface IGrouping<K, T> : IEnumerable<T> { K Key { get; } }
  public interface IOrderedEnumerable<T> : IEnumerable<T> { }
  /// <summary>Questions about lists: <c>list.Where(x => x > 2).OrderBy(x => x)</c>.</summary>
  public static class Enumerable {
    [Erased] public static IEnumerable<T> Where<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static IEnumerable<T> Where<T>(this IEnumerable<T> source, Func<T, int, bool> test);
    [Erased] public static IEnumerable<R> Select<T, R>(this IEnumerable<T> source, Func<T, R> selector); [Erased] public static IEnumerable<R> Select<T, R>(this IEnumerable<T> source, Func<T, int, R> selector); [Erased] public static IEnumerable<R> SelectMany<T, R>(this IEnumerable<T> source, Func<T, IEnumerable<R>> selector);
    [Erased] public static IOrderedEnumerable<T> OrderBy<T, K>(this IEnumerable<T> source, Func<T, K> key); [Erased] public static IOrderedEnumerable<T> OrderByDescending<T, K>(this IEnumerable<T> source, Func<T, K> key); [Erased] public static IOrderedEnumerable<T> ThenBy<T, K>(this IOrderedEnumerable<T> source, Func<T, K> key); [Erased] public static IOrderedEnumerable<T> ThenByDescending<T, K>(this IOrderedEnumerable<T> source, Func<T, K> key);
    [Erased] public static IEnumerable<T> Take<T>(this IEnumerable<T> source, int count); [Erased] public static IEnumerable<T> Skip<T>(this IEnumerable<T> source, int count); [Erased] public static IEnumerable<T> TakeWhile<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static IEnumerable<T> SkipWhile<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static IEnumerable<T> TakeLast<T>(this IEnumerable<T> source, int count); [Erased] public static IEnumerable<T> SkipLast<T>(this IEnumerable<T> source, int count);
    [Erased] public static IEnumerable<T> Distinct<T>(this IEnumerable<T> source); [Erased] public static IEnumerable<T> Reverse<T>(this IEnumerable<T> source); [Erased] public static IEnumerable<T> Concat<T>(this IEnumerable<T> source, IEnumerable<T> other); [Erased] public static IEnumerable<T> Append<T>(this IEnumerable<T> source, T item); [Erased] public static IEnumerable<T> Prepend<T>(this IEnumerable<T> source, T item); [Erased] public static IEnumerable<T> Union<T>(this IEnumerable<T> source, IEnumerable<T> other); [Erased] public static IEnumerable<T> Intersect<T>(this IEnumerable<T> source, IEnumerable<T> other); [Erased] public static IEnumerable<T> Except<T>(this IEnumerable<T> source, IEnumerable<T> other);
    [Erased] public static IEnumerable<IGrouping<K, T>> GroupBy<T, K>(this IEnumerable<T> source, Func<T, K> key); [Erased] public static IEnumerable<R> Zip<A, B, R>(this IEnumerable<A> source, IEnumerable<B> other, Func<A, B, R> join); public static IEnumerable<T[]> Chunk<T>(this IEnumerable<T> source, int size); public static IEnumerable<T> DefaultIfEmpty<T>(this IEnumerable<T> source); [JS("DefaultIfEmptyValue")] [Erased] public static IEnumerable<T> DefaultIfEmpty<T>(this IEnumerable<T> source, T other); public static IEnumerable<R> OfType<R>(this IEnumerable source); public static IEnumerable<R> Cast<R>(this IEnumerable source); [Erased] public static IEnumerable<T> AsEnumerable<T>(this IEnumerable<T> source);
    [Erased] public static T First<T>(this IEnumerable<T> source); [Erased] public static T First<T>(this IEnumerable<T> source, Func<T, bool> test); public static T FirstOrDefault<T>(this IEnumerable<T> source); public static T FirstOrDefault<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static T Last<T>(this IEnumerable<T> source); [Erased] public static T Last<T>(this IEnumerable<T> source, Func<T, bool> test); public static T LastOrDefault<T>(this IEnumerable<T> source); public static T LastOrDefault<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static T Single<T>(this IEnumerable<T> source); [Erased] public static T Single<T>(this IEnumerable<T> source, Func<T, bool> test); public static T SingleOrDefault<T>(this IEnumerable<T> source); public static T SingleOrDefault<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static T ElementAt<T>(this IEnumerable<T> source, int index); public static T ElementAtOrDefault<T>(this IEnumerable<T> source, int index);
    [Erased] public static bool Any<T>(this IEnumerable<T> source); [Erased] public static bool Any<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static bool All<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static bool Contains<T>(this IEnumerable<T> source, T item); [Erased] public static int Count<T>(this IEnumerable<T> source); [Erased] public static int Count<T>(this IEnumerable<T> source, Func<T, bool> test); [Erased] public static bool SequenceEqual<T>(this IEnumerable<T> source, IEnumerable<T> other);
    [JS("SumInt")] public static int Sum(this IEnumerable<int> source); public static float Sum(this IEnumerable<float> source); public static double Sum(this IEnumerable<double> source); public static long Sum(this IEnumerable<long> source); [Erased] [JS("SumIntBy")] public static int Sum<T>(this IEnumerable<T> source, Func<T, int> selector); [Erased] [JS("SumBy")] public static float Sum<T>(this IEnumerable<T> source, Func<T, float> selector); [Erased] [JS("SumBy")] public static double Sum<T>(this IEnumerable<T> source, Func<T, double> selector);
    public static double Average(this IEnumerable<int> source); public static float Average(this IEnumerable<float> source); public static double Average(this IEnumerable<double> source); [Erased] [JS("AverageBy")] public static double Average<T>(this IEnumerable<T> source, Func<T, int> selector); [Erased] [JS("AverageBy")] public static float Average<T>(this IEnumerable<T> source, Func<T, float> selector); [Erased] [JS("AverageBy")] public static double Average<T>(this IEnumerable<T> source, Func<T, double> selector);
    [Erased] public static T Min<T>(this IEnumerable<T> source); [Erased] public static T Max<T>(this IEnumerable<T> source); [Erased] [JS("MinOf")] public static R Min<T, R>(this IEnumerable<T> source, Func<T, R> selector); [Erased] [JS("MaxOf")] public static R Max<T, R>(this IEnumerable<T> source, Func<T, R> selector); [Erased] public static T MinBy<T, K>(this IEnumerable<T> source, Func<T, K> key); [Erased] public static T MaxBy<T, K>(this IEnumerable<T> source, Func<T, K> key);
    [Erased] public static T Aggregate<T>(this IEnumerable<T> source, Func<T, T, T> step); [Erased] [JS("AggregateFrom")] public static R Aggregate<T, R>(this IEnumerable<T> source, R seed, Func<R, T, R> step);
    public static List<T> ToList<T>(this IEnumerable<T> source); public static T[] ToArray<T>(this IEnumerable<T> source); public static HashSet<T> ToHashSet<T>(this IEnumerable<T> source); public static Dictionary<K, T> ToDictionary<T, K>(this IEnumerable<T> source, Func<T, K> key); [JS("ToDictionaryOf")] public static Dictionary<K, V> ToDictionary<T, K, V>(this IEnumerable<T> source, Func<T, K> key, Func<T, V> value);
    public static IEnumerable<int> Range(int start, int count); [Erased] public static IEnumerable<T> Repeat<T>(T item, int count); [Erased] public static IEnumerable<T> Empty<T>();
  }
}
