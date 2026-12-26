// What scripts can use from the engine. The compiler reads this file to check scripts, and the
// editor shows its comments; the code behind it is in ../../core, ../../render, ../../physics and so on.
// The words in [ ] are explained in system.cs. Two rules for structs (Vector3, Color, …):
//   a field     is where the engine keeps the value: the compiler makes a copy when a script reads it
//   a property  makes a new value whenever it is read
using System;
using System.Collections;
using System.Collections.Generic;

namespace Slopworks {

  // --- words in [ ] that scripts can write -----------------------------------------------------------------

  /// Shows a private variable in the Inspector and saves it.
  public class SerializeField : Attribute { }
  /// Saves a public variable without showing it in the Inspector.
  public class HideInInspector : Attribute { }
  /// Shows a number as a slider: [Range(0, 10)].
  public class RangeAttribute : Attribute { public RangeAttribute(float min, float max); }
  /// The smallest number that can be entered: [Min(0)].
  public class MinAttribute : Attribute { public MinAttribute(float min); }
  /// A heading above a variable in the Inspector.
  public class HeaderAttribute : Attribute { public HeaderAttribute(string header); }
  /// An explanation that appears when the mouse is on the variable's name.
  public class TooltipAttribute : Attribute { public TooltipAttribute(string tooltip); }
  /// Some room above a variable in the Inspector.
  public class SpaceAttribute : Attribute { public SpaceAttribute(); public SpaceAttribute(float height); }
  /// A text with several lines.
  public class TextAreaAttribute : Attribute { public TextAreaAttribute(); public TextAreaAttribute(int minLines, int maxLines); }
  /// A text with several lines.
  public class MultilineAttribute : Attribute { public MultilineAttribute(); public MultilineAttribute(int lines); }
  /// Adds another component together with this one: [RequireComponent(typeof(Rigidbody))].
  public class RequireComponent : Attribute { public RequireComponent(Type one); public RequireComponent(Type one, Type two); public RequireComponent(Type one, Type two, Type three); }
  /// Lets the Project window create assets of this ScriptableObject: [CreateAssetMenu(menuName = "Game/Gun")].
  public class CreateAssetMenuAttribute : Attribute { public string fileName; public string menuName; public int order; }
  /// Where the script is in the Add Component menu.
  public class AddComponentMenu : Attribute { public AddComponentMenu(string menuName); public AddComponentMenu(string menuName, int order); }
  /// An object can have this component only once.
  public class DisallowMultipleComponent : Attribute { }
  /// Clicking a part of the object in the scene selects this one.
  public class SelectionBaseAttribute : Attribute { }
  /// Marks a method that can be called from a menu. It has no effect here.
  public class ContextMenu : Attribute { public ContextMenu(string itemName); }
  /// Where to read more about a script. It has no effect here.
  public class HelpURLAttribute : Attribute { public HelpURLAttribute(string url); }

  // --- objects and components -----------------------------------------------------------------------------------

  /// The base of everything the engine keeps track of: game objects, components and assets.
  public class Object {
    /// The name in the Hierarchy or the Project window.
    public string name { get; set; }
    public int GetInstanceID(); public string ToString(); public bool Equals(object other); public int GetHashCode();
    /// Makes a copy of an object or a prefab and puts it into the scene.
    [Erased] public static T Instantiate<T>(T original) where T : Object;
    [Erased] public static T Instantiate<T>(T original, Transform parent) where T : Object;
    [Erased] public static T Instantiate<T>(T original, Transform parent, bool worldPositionStays) where T : Object;
    [Erased] public static T Instantiate<T>(T original, Vector3 position, Quaternion rotation) where T : Object;
    [Erased] public static T Instantiate<T>(T original, Vector3 position, Quaternion rotation, Transform parent) where T : Object;
    /// Removes an object, a component or an asset at the end of this frame, or after some seconds.
    public static void Destroy(Object obj, float delay = 0);
    /// Removes something right now. Use Destroy in games.
    public static void DestroyImmediate(Object obj);
    /// Keeps an object when another scene is loaded.
    public static void DontDestroyOnLoad(Object obj);
    /// Any object of this kind in the scene, or null. It looks at everything, so don't call it in every frame.
    public static T FindObjectOfType<T>(bool includeInactive = false); public static Object FindObjectOfType(Type type, bool includeInactive = false);
    /// The first object of this kind in the Hierarchy, or null.
    [JS("FindObjectOfType")] public static T FindFirstObjectByType<T>(FindObjectsInactive inactive = FindObjectsInactive.Exclude);
    [JS("FindObjectOfType")] public static T FindAnyObjectByType<T>(FindObjectsInactive inactive = FindObjectsInactive.Exclude);
    /// All objects of this kind in the scene.
    public static T[] FindObjectsOfType<T>(bool includeInactive = false); public static Object[] FindObjectsOfType(Type type, bool includeInactive = false);
    public static T[] FindObjectsByType<T>(FindObjectsSortMode sort); public static T[] FindObjectsByType<T>(FindObjectsInactive inactive, FindObjectsSortMode sort);
    [Inline("$x.same($1,$2)")] public static bool operator ==(Object a, Object b);
    [Inline("!$x.same($1,$2)")] public static bool operator !=(Object a, Object b);
    [Inline("$x.alive($1)")] public static implicit operator bool(Object obj);
  }
  /// Whether objects that are switched off count.
  public enum FindObjectsInactive { Exclude = 0, Include = 1 }
  /// The order of the results. They are always in the order of the Hierarchy.
  public enum FindObjectsSortMode { None = 0, InstanceID = 1 }

  /// A thing in the scene. What it is and does comes from its components.
  public class GameObject : Object {
    public GameObject(); public GameObject(string name);
    /// With components: new GameObject("Lamp", typeof(Light)).
    [JS("$With")] public GameObject(string name, params Type[] components);
    /// Its place, direction and size.
    public Transform transform { get; } public GameObject gameObject { get; }
    /// A word to recognise it by, such as "Player".
    public string tag { get; set; }
    /// The number of its layer, from 0 to 31. Cameras and physics can leave layers out.
    public int layer { get; set; }
    public bool isStatic { get; set; }
    /// The scene it is in.
    public Scene scene { get; }
    /// Whether it is switched on itself.
    public bool activeSelf { get; }
    /// Whether it is really on: it and everything it hangs on.
    public bool activeInHierarchy { get; }
    /// Switches it on or off, together with everything that hangs on it.
    public void SetActive(bool value);
    public bool CompareTag(string tag);
    /// Adds a component and returns it.
    public T AddComponent<T>() where T : Component; public Component AddComponent(Type type);
    /// Its component of this kind, or null.
    public T GetComponent<T>(); public Component GetComponent(Type type);
    /// Like GetComponent, and says whether there is one.
    public bool TryGetComponent<T>(out T component); public bool TryGetComponent(Type type, out Component component);
    public T[] GetComponents<T>(); public Component[] GetComponents(Type type);
    /// Looks at this object first, then at everything that hangs on it.
    public T GetComponentInChildren<T>(bool includeInactive = false); public Component GetComponentInChildren(Type type, bool includeInactive = false);
    public T[] GetComponentsInChildren<T>(bool includeInactive = false); public Component[] GetComponentsInChildren(Type type, bool includeInactive = false);
    /// Looks at this object first, then at the ones it hangs on.
    public T GetComponentInParent<T>(bool includeInactive = false); public Component GetComponentInParent(Type type, bool includeInactive = false);
    public T[] GetComponentsInParent<T>(bool includeInactive = false); public Component[] GetComponentsInParent(Type type, bool includeInactive = false);
    /// Calls a method on every script of this object that has it.
    public void SendMessage(string methodName, object value = null, SendMessageOptions options = SendMessageOptions.RequireReceiver);
    [Inline("$0.SendMessage($1,null,$2)")] public void SendMessage(string methodName, SendMessageOptions options);
    /// The same for this object and all it hangs on.
    public void SendMessageUpwards(string methodName, object value = null);
    /// The same for this object and everything that hangs on it.
    public void BroadcastMessage(string methodName, object value = null);
    /// Finds an object that is switched on, by its name or path: "Player" or "Player/Camera". Slow: do it once and keep the result.
    public static GameObject Find(string name);
    /// An object with this tag, or null.
    public static GameObject FindWithTag(string tag); [JS("FindWithTag")] public static GameObject FindGameObjectWithTag(string tag);
    public static GameObject[] FindGameObjectsWithTag(string tag);
    /// Makes a cube, a ball or another simple shape, with a collider.
    public static GameObject CreatePrimitive(PrimitiveType type);
  }
  /// Simple shapes.
  public enum PrimitiveType { Sphere = 0, Capsule = 1, Cylinder = 2, Cube = 3, Plane = 4, Quad = 5 }
  /// Whether it is a mistake if no script has the method.
  public enum SendMessageOptions { RequireReceiver = 0, DontRequireReceiver = 1 }

  /// A part of a game object that gives it a look or an ability.
  public class Component : Object {
    /// The object it belongs to.
    public GameObject gameObject { get; }
    public Transform transform { get; }
    public string tag { get; set; }
    public bool CompareTag(string tag);
    /// The component of this kind on the same object, or null.
    public T GetComponent<T>(); public Component GetComponent(Type type);
    /// Like GetComponent, and says whether there is one.
    public bool TryGetComponent<T>(out T component); public bool TryGetComponent(Type type, out Component component);
    public T[] GetComponents<T>(); public Component[] GetComponents(Type type);
    /// Looks at this object first, then at everything that hangs on it.
    public T GetComponentInChildren<T>(bool includeInactive = false); public Component GetComponentInChildren(Type type, bool includeInactive = false);
    public T[] GetComponentsInChildren<T>(bool includeInactive = false); public Component[] GetComponentsInChildren(Type type, bool includeInactive = false);
    /// Looks at this object first, then at the ones it hangs on.
    public T GetComponentInParent<T>(bool includeInactive = false); public Component GetComponentInParent(Type type, bool includeInactive = false);
    public T[] GetComponentsInParent<T>(bool includeInactive = false); public Component[] GetComponentsInParent(Type type, bool includeInactive = false);
    public void SendMessage(string methodName, object value = null, SendMessageOptions options = SendMessageOptions.RequireReceiver);
    [Inline("$0.SendMessage($1,null,$2)")] public void SendMessage(string methodName, SendMessageOptions options);
    public void SendMessageUpwards(string methodName, object value = null);
    public void BroadcastMessage(string methodName, object value = null);
  }
  /// A component that can be switched on and off.
  public class Behaviour : Component {
    public bool enabled { get; set; }
    /// Whether it is switched on and its object is too.
    public bool isActiveAndEnabled { get; }
  }

  /// The base of your scripts. The engine calls Awake, Start, Update and the other messages by their names.
  public class MonoBehaviour : Behaviour {
    /// Runs a method that waits with 'yield return', next to everything else.
    public Coroutine StartCoroutine(IEnumerator routine); public Coroutine StartCoroutine(string methodName, object value = null);
    public void StopCoroutine(Coroutine routine); public void StopCoroutine(IEnumerator routine); public void StopCoroutine(string methodName);
    public void StopAllCoroutines();
    /// Calls a method after some seconds: Invoke("Explode", 2).
    public void Invoke(string methodName, float seconds);
    /// Calls a method after some seconds, and then again and again.
    public void InvokeRepeating(string methodName, float seconds, float every);
    public void CancelInvoke(); public void CancelInvoke(string methodName);
    public bool IsInvoking(); public bool IsInvoking(string methodName);
    /// The same as Debug.Log.
    [Inline("$x.Debug.Log($1)")] public static void print(object message);
  }

  /// Where an object is, how it is turned and how large it is. The objects that hang on it move with it.
  public class Transform : Component, IEnumerable {
    /// The place in the world, in metres.
    public Vector3 position { get; set; }
    /// The place relative to the parent.
    public Vector3 localPosition { get; set; }
    /// The direction in the world.
    public Quaternion rotation { get; set; } public Quaternion localRotation { get; set; }
    /// The direction as three angles in degrees.
    public Vector3 eulerAngles { get; set; } public Vector3 localEulerAngles { get; set; }
    /// The size relative to the parent. 1 is the normal size.
    public Vector3 localScale { get; set; }
    /// The size in the world.
    public Vector3 lossyScale { get; }
    /// The way it looks (the blue arrow).
    public Vector3 forward { get; set; }
    /// Its right side (the red arrow).
    public Vector3 right { get; set; }
    /// Its top (the green arrow).
    public Vector3 up { get; set; }
    /// The object it hangs on, or null.
    public Transform parent { get; set; }
    /// The topmost object it hangs on, or itself.
    public Transform root { get; }
    public int childCount { get; }
    public bool hasChanged { get; set; }
    public Matrix4x4 localToWorldMatrix { get; } public Matrix4x4 worldToLocalMatrix { get; }
    public Transform GetChild(int index);
    /// Hangs it on another object, or on nothing with null.
    public void SetParent(Transform parent, bool worldPositionStays = true);
    public int GetSiblingIndex(); public void SetSiblingIndex(int index); public void SetAsFirstSibling(); public void SetAsLastSibling();
    public void DetachChildren(); public bool IsChildOf(Transform parent);
    /// A child by its name or path, or null.
    public Transform Find(string path);
    /// Moves it. With Space.Self (the usual one) along its own directions.
    public void Translate(Vector3 translation, Space relativeTo = Space.Self); public void Translate(Vector3 translation, Transform relativeTo);
    public void Translate(float x, float y, float z, Space relativeTo = Space.Self); public void Translate(float x, float y, float z, Transform relativeTo);
    /// Turns it by this many degrees around each axis.
    public void Rotate(Vector3 angles, Space relativeTo = Space.Self); public void Rotate(float x, float y, float z, Space relativeTo = Space.Self);
    [JS("RotateAxis")] public void Rotate(Vector3 axis, float angle, Space relativeTo = Space.Self);
    /// Moves it in a circle around a point.
    public void RotateAround(Vector3 point, Vector3 axis, float angle);
    /// Turns it so that it looks at a place or an object.
    public void LookAt(Transform target); public void LookAt(Vector3 target); public void LookAt(Transform target, Vector3 up); public void LookAt(Vector3 target, Vector3 up);
    public void SetPositionAndRotation(Vector3 position, Quaternion rotation); public void SetLocalPositionAndRotation(Vector3 position, Quaternion rotation);
    /// From a place on this object to the place in the world.
    public Vector3 TransformPoint(Vector3 point); [Inline("$0.TransformPoint(new $x.Vector3($1,$2,$3))")] public Vector3 TransformPoint(float x, float y, float z);
    /// From a place in the world to the place on this object.
    public Vector3 InverseTransformPoint(Vector3 point);
    public Vector3 TransformDirection(Vector3 direction); [Inline("$0.TransformDirection(new $x.Vector3($1,$2,$3))")] public Vector3 TransformDirection(float x, float y, float z); public Vector3 InverseTransformDirection(Vector3 direction);
    public Vector3 TransformVector(Vector3 vector); public Vector3 InverseTransformVector(Vector3 vector);
  }
  /// Whose directions count: the world's or the object's own.
  public enum Space { World = 0, Self = 1 }

  /// Data that is kept in a file of its own, such as the values of a weapon. Make assets of it in the Project window.
  [Ctor] public class ScriptableObject : Object {
    public static T CreateInstance<T>() where T : ScriptableObject; public static ScriptableObject CreateInstance(Type type);
  }
  /// A text file of the project.
  public class TextAsset : Object { public string text { get; } public byte[] bytes { get; } }
  /// Finds assets by their path while the game runs. Easier: a public variable, filled in the Inspector.
  public static class Resources {
    /// An asset by its path without the ending: Resources.Load<AudioClip>("Sounds/Shot"). Null if there is none.
    public static T Load<T>(string path) where T : Object; [Inline("$x.Resources.Load($x.Object,$1)")] public static Object Load(string path); [Inline("$x.Resources.Load($2,$1)")] public static Object Load(string path, Type type);
    public static T[] LoadAll<T>(string folder) where T : Object;
  }

  // --- waiting ---------------------------------------------------------------------------------------------------------------

  /// Something that a coroutine can wait for.
  public class YieldInstruction { }
  /// Waits this long in game time: yield return new WaitForSeconds(2).
  public class WaitForSeconds : YieldInstruction { public WaitForSeconds(float seconds); }
  /// Waits until the next step of the physics.
  public class WaitForFixedUpdate : YieldInstruction { public WaitForFixedUpdate(); }
  /// Waits until everything else in this frame is done.
  public class WaitForEndOfFrame : YieldInstruction { public WaitForEndOfFrame(); }
  /// A coroutine that is running.
  public class Coroutine : YieldInstruction { }
  /// Inherit from this to make something of your own to wait for.
  [Ctor] public abstract class CustomYieldInstruction : IEnumerator { public abstract bool keepWaiting { get; } [Inline("null")] public object Current { get; } [Inline("$0.keepWaiting")] public bool MoveNext(); public virtual void Reset(); }
  /// Waits this long, even when Time.timeScale is 0.
  public class WaitForSecondsRealtime : CustomYieldInstruction { public WaitForSecondsRealtime(float seconds); }
  /// Waits until this is true: yield return new WaitUntil(() => door.isOpen).
  public class WaitUntil : CustomYieldInstruction { public WaitUntil(Func<bool> predicate); }
  /// Waits as long as this is true.
  public class WaitWhile : CustomYieldInstruction { public WaitWhile(Func<bool> predicate); }
  /// Something that takes a while, such as loading a scene.
  public class AsyncOperation : YieldInstruction { public bool isDone { get; } public float progress { get; } public bool allowSceneActivation { get; set; } }

  // --- the running game ----------------------------------------------------------------------------------------------------------

  /// How much time has passed.
  public static class Time {
    /// Seconds since the last frame. Multiply speeds with it, so that they don't depend on how fast the computer is.
    public static float deltaTime { get; }
    /// Seconds since the game started.
    public static float time { get; }
    /// How fast time runs: 1 is normal, 0.5 is slow motion, 0 is a pause.
    public static float timeScale { get; set; }
    /// Seconds between two steps of the physics (0.02).
    public static float fixedDeltaTime { get; set; } public static float fixedTime { get; } public static bool inFixedTimeStep { get; }
    /// These go on when timeScale is 0.
    public static float unscaledTime { get; } public static float unscaledDeltaTime { get; } public static float realtimeSinceStartup { get; }
    public static float smoothDeltaTime { get; } public static float maximumDeltaTime { get; set; } public static float timeSinceLevelLoad { get; }
    public static int frameCount { get; }
  }
  /// Messages for the Console, and lines that show what a script is doing.
  public static class Debug {
    public static void Log(object message, Object about = null); public static void LogWarning(object message, Object about = null); public static void LogError(object message, Object about = null);
    [Inline("$x.Debug.LogFormat($1,...$2)")] public static void LogFormat(string format, params object[] values);
    [Inline("$x.Debug.LogWarningFormat($1,...$2)")] public static void LogWarningFormat(string format, params object[] values);
    [Inline("$x.Debug.LogErrorFormat($1,...$2)")] public static void LogErrorFormat(string format, params object[] values);
    public static void LogException(Exception exception, Object about = null);
    /// Shows an error if this isn't true.
    public static void Assert(bool condition); public static void Assert(bool condition, object message);
    /// Draws a line in the scene, for one frame or for some seconds. Only visible in the editor.
    public static void DrawLine(Vector3 from, Vector3 to); public static void DrawLine(Vector3 from, Vector3 to, Color color, float seconds = 0);
    public static void DrawRay(Vector3 from, Vector3 direction); public static void DrawRay(Vector3 from, Vector3 direction, Color color, float seconds = 0);
    /// Pauses the game in the editor.
    public static void Break();
    public static bool isDebugBuild { get; }
  }
  /// Lines in the editor, drawn in OnDrawGizmos and OnDrawGizmosSelected.
  public static class Gizmos {
    public static Color color; public static Matrix4x4 matrix { get; set; }
    public static void DrawLine(Vector3 from, Vector3 to); public static void DrawRay(Vector3 from, Vector3 direction); [Inline("$x.Gizmos.DrawRay($1.origin,$1.direction)")] public static void DrawRay(Ray ray);
    public static void DrawWireSphere(Vector3 center, float radius); public static void DrawWireCube(Vector3 center, Vector3 size);
    /// Lines only, like DrawWireSphere.
    public static void DrawSphere(Vector3 center, float radius); public static void DrawCube(Vector3 center, Vector3 size);
  }
  /// The game as a whole.
  public static class Application {
    public static bool isPlaying { get; } public static bool isEditor { get; } public static bool isFocused { get; } public static bool isMobilePlatform { get; }
    public static string productName { get; } public static string companyName { get; } public static string version { get; }
    /// Ends the game. In the editor it goes back to editing.
    public static void Quit();
    public static void OpenURL(string url);
    /// These have no effect: a frame is drawn whenever the screen can show one.
    public static int targetFrameRate { get; set; } public static bool runInBackground { get; set; }
  }
  /// Keeps numbers and texts when the game is closed, such as the best score.
  public static class PlayerPrefs {
    public static int GetInt(string key, int defaultValue = 0); public static float GetFloat(string key, float defaultValue = 0); public static string GetString(string key, string defaultValue = "");
    public static void SetInt(string key, int value); public static void SetFloat(string key, float value); public static void SetString(string key, string value);
    public static bool HasKey(string key); public static void DeleteKey(string key); public static void DeleteAll();
    /// Everything is saved after each frame anyway. This does it now.
    public static void Save();
  }
  /// A scene that is open.
  public class Scene { public string name { get; } public string path { get; } public int buildIndex { get; } public bool isLoaded { get; } public int rootCount { get; } public GameObject[] GetRootGameObjects(); }
  /// Changes to another scene.
  public static class SceneManager {
    /// Loads a scene by its name or its number in the project settings. It appears in the next frame.
    public static void LoadScene(string sceneName, LoadSceneMode mode = LoadSceneMode.Single); public static void LoadScene(int buildIndex, LoadSceneMode mode = LoadSceneMode.Single);
    public static AsyncOperation LoadSceneAsync(string sceneName, LoadSceneMode mode = LoadSceneMode.Single); public static AsyncOperation LoadSceneAsync(int buildIndex, LoadSceneMode mode = LoadSceneMode.Single);
    public static Scene GetActiveScene(); public static int sceneCount { get; } public static int sceneCountInBuildSettings { get; }
    /// Is called when a scene was loaded.
    public static event UnityAction<Scene, LoadSceneMode> sceneLoaded;
  }
  /// Single: the new scene replaces the old one. Additive isn't supported.
  public enum LoadSceneMode { Single = 0, Additive = 1 }
  /// Sky, light from all around, and fog of the open scene.
  public static class RenderSettings {
    public static SkyKind sky { get; set; } public static Light sun { get; set; } public static bool blockySky { get; set; }
    public static Color skyTop { get; set; } public static Color skyHorizon { get; set; } public static Color skyGround { get; set; } public static float sunSize { get; set; } public static float clouds { get; set; } public static float stars { get; set; }
    /// Light that comes from everywhere.
    public static Color ambientColor { get; set; } public static Color ambientLight { get; set; } public static float ambientIntensity { get; set; }
    /// Light of lamps in block worlds, and how bright a place without any light is.
    public static Color lampColor { get; set; } public static float minimumLight { get; set; }
    public static bool fog { get; set; } public static FogMode fogMode { get; set; } public static bool fogMatchesSky { get; set; } public static Color fogColor { get; set; } public static float fogDensity { get; set; }
    /// For linear fog: where it starts, and where nothing can be seen any more.
    public static float fogStart { get; set; } public static float fogEnd { get; set; } public static float fogStartDistance { get; set; } public static float fogEndDistance { get; set; }
    public static float shadowDistance { get; set; } public static float exposure { get; set; } public static float bloom { get; set; } public static float bloomThreshold { get; set; } public static float vignette { get; set; }
  }
  /// What is behind everything: a sky with sun and clouds, three colours, or nothing.
  public enum SkyKind { Sky = 0, Gradient = 1, None = 2 }
  /// How fog gets thicker with distance.
  public enum FogMode { Linear = 0, Exponential = 1, ExponentialSquared = 2 }

  // --- maths --------------------------------------------------------------------------------------------------------------------------------

  /// Three numbers: a place, a direction or a size.
  public struct Vector3 {
    public float x, y, z;
    public Vector3(float x, float y, float z); public Vector3(float x, float y);
    /// (0, 0, 0)
    public static Vector3 zero { get; }
    /// (1, 1, 1)
    public static Vector3 one { get; }
    public static Vector3 up { get; } public static Vector3 down { get; } public static Vector3 left { get; } public static Vector3 right { get; } public static Vector3 forward { get; } public static Vector3 back { get; } public static Vector3 positiveInfinity { get; } public static Vector3 negativeInfinity { get; }
    /// How long it is.
    public float magnitude { get; }
    /// The length times itself. Quicker, and good enough to compare distances.
    public float sqrMagnitude { get; }
    /// The same direction, one metre long.
    public Vector3 normalized { get; }
    public float this[int index] { get; set; }
    public void Set(float x, float y, float z); public void Normalize(); public void Scale(Vector3 scale); public bool Equals(object other); public string ToString(); public string ToString(string format);
    public static Vector3 Normalize(Vector3 value); public static float Magnitude(Vector3 value);
    /// How far two places are from each other.
    public static float Distance(Vector3 a, Vector3 b);
    /// 1 for the same direction, 0 for a right angle, -1 for the opposite (for vectors of length 1).
    public static float Dot(Vector3 a, Vector3 b);
    /// A direction at a right angle to both.
    public static Vector3 Cross(Vector3 a, Vector3 b);
    /// A place between a and b: 0 is a, 1 is b, 0.5 is the middle.
    public static Vector3 Lerp(Vector3 a, Vector3 b, float t); public static Vector3 LerpUnclamped(Vector3 a, Vector3 b, float t); public static Vector3 Slerp(Vector3 a, Vector3 b, float t);
    /// A step towards the target that never goes past it.
    public static Vector3 MoveTowards(Vector3 current, Vector3 target, float maxStep); public static Vector3 RotateTowards(Vector3 current, Vector3 target, float maxRadians, float maxStep);
    /// Moves softly towards a target. Keep 'velocity' in a variable of your own.
    public static Vector3 SmoothDamp(Vector3 current, Vector3 target, ref Vector3 velocity, float smoothTime); public static Vector3 SmoothDamp(Vector3 current, Vector3 target, ref Vector3 velocity, float smoothTime, float maxSpeed); public static Vector3 SmoothDamp(Vector3 current, Vector3 target, ref Vector3 velocity, float smoothTime, float maxSpeed, float deltaTime);
    /// The angle between two directions, in degrees.
    public static float Angle(Vector3 from, Vector3 to); public static float SignedAngle(Vector3 from, Vector3 to, Vector3 axis);
    public static Vector3 Project(Vector3 vector, Vector3 onto); public static Vector3 ProjectOnPlane(Vector3 vector, Vector3 planeNormal); public static Vector3 Reflect(Vector3 direction, Vector3 normal);
    public static Vector3 Scale(Vector3 a, Vector3 b); public static Vector3 Min(Vector3 a, Vector3 b); public static Vector3 Max(Vector3 a, Vector3 b); public static Vector3 ClampMagnitude(Vector3 vector, float maxLength);
    public static Vector3 operator +(Vector3 a, Vector3 b); public static Vector3 operator -(Vector3 a, Vector3 b); public static Vector3 operator -(Vector3 a); public static Vector3 operator *(Vector3 a, float b); public static Vector3 operator *(float a, Vector3 b); public static Vector3 operator /(Vector3 a, float b);
    public static bool operator ==(Vector3 a, Vector3 b); public static bool operator !=(Vector3 a, Vector3 b);
  }
  /// Two numbers: a place on the screen or on a map.
  public struct Vector2 {
    public float x, y;
    public Vector2(float x, float y);
    public static Vector2 zero { get; } public static Vector2 one { get; } public static Vector2 up { get; } public static Vector2 down { get; } public static Vector2 left { get; } public static Vector2 right { get; }
    public float magnitude { get; } public float sqrMagnitude { get; } public Vector2 normalized { get; } public float this[int index] { get; set; }
    public void Set(float x, float y); public void Normalize(); public void Scale(Vector2 scale); public bool Equals(object other); public string ToString(); public string ToString(string format);
    public static float Dot(Vector2 a, Vector2 b); public static float Distance(Vector2 a, Vector2 b); public static Vector2 Lerp(Vector2 a, Vector2 b, float t); public static Vector2 LerpUnclamped(Vector2 a, Vector2 b, float t); public static Vector2 MoveTowards(Vector2 current, Vector2 target, float maxStep);
    public static float Angle(Vector2 from, Vector2 to); public static float SignedAngle(Vector2 from, Vector2 to); public static Vector2 Perpendicular(Vector2 direction); public static Vector2 Scale(Vector2 a, Vector2 b); public static Vector2 Min(Vector2 a, Vector2 b); public static Vector2 Max(Vector2 a, Vector2 b); public static Vector2 ClampMagnitude(Vector2 vector, float maxLength);
    public static Vector2 operator +(Vector2 a, Vector2 b); public static Vector2 operator -(Vector2 a, Vector2 b); public static Vector2 operator -(Vector2 a); public static Vector2 operator *(Vector2 a, float b); public static Vector2 operator *(float a, Vector2 b); public static Vector2 operator *(Vector2 a, Vector2 b); public static Vector2 operator /(Vector2 a, float b);
    public static bool operator ==(Vector2 a, Vector2 b); public static bool operator !=(Vector2 a, Vector2 b);
    public static implicit operator Vector3(Vector2 v); public static implicit operator Vector2(Vector3 v);
  }
  /// Three whole numbers, such as the place of a block.
  public struct Vector3Int {
    public int x, y, z;
    public Vector3Int(int x, int y, int z); public Vector3Int(int x, int y);
    public static Vector3Int zero { get; } public static Vector3Int one { get; } public static Vector3Int up { get; } public static Vector3Int down { get; } public static Vector3Int left { get; } public static Vector3Int right { get; } public static Vector3Int forward { get; } public static Vector3Int back { get; }
    public float magnitude { get; } public int sqrMagnitude { get; } public void Set(int x, int y, int z); public bool Equals(object other); public string ToString();
    /// The block a place is in.
    public static Vector3Int FloorToInt(Vector3 v); public static Vector3Int RoundToInt(Vector3 v); public static Vector3Int CeilToInt(Vector3 v); public static float Distance(Vector3Int a, Vector3Int b);
    public static Vector3Int operator +(Vector3Int a, Vector3Int b); public static Vector3Int operator -(Vector3Int a, Vector3Int b); public static Vector3Int operator -(Vector3Int a); public static Vector3Int operator *(Vector3Int a, int b); public static Vector3Int operator *(int a, Vector3Int b);
    public static bool operator ==(Vector3Int a, Vector3Int b); public static bool operator !=(Vector3Int a, Vector3Int b); public static implicit operator Vector3(Vector3Int v);
  }
  /// Two whole numbers.
  public struct Vector2Int {
    public int x, y;
    public Vector2Int(int x, int y);
    public static Vector2Int zero { get; } public static Vector2Int one { get; } public static Vector2Int up { get; } public static Vector2Int down { get; } public static Vector2Int left { get; } public static Vector2Int right { get; }
    public float magnitude { get; } public int sqrMagnitude { get; } public bool Equals(object other); public string ToString();
    public static Vector2Int FloorToInt(Vector2 v); public static Vector2Int RoundToInt(Vector2 v); public static float Distance(Vector2Int a, Vector2Int b);
    public static Vector2Int operator +(Vector2Int a, Vector2Int b); public static Vector2Int operator -(Vector2Int a, Vector2Int b); public static Vector2Int operator -(Vector2Int a); public static Vector2Int operator *(Vector2Int a, int b);
    public static bool operator ==(Vector2Int a, Vector2Int b); public static bool operator !=(Vector2Int a, Vector2Int b); public static implicit operator Vector2(Vector2Int v);
  }
  /// A direction that something is turned to. Make one from angles with Quaternion.Euler(0, 90, 0).
  public struct Quaternion {
    public float x, y, z, w;
    public Quaternion(float x, float y, float z, float w);
    /// Not turned at all.
    public static Quaternion identity { get; }
    /// The angles around the three axes, in degrees.
    public Vector3 eulerAngles { get; set; } public Quaternion normalized { get; }
    public void Normalize(); public void Set(float x, float y, float z, float w); public void ToAngleAxis(out float angle, out Vector3 axis); public bool Equals(object other); public string ToString();
    /// Turned by these angles in degrees.
    public static Quaternion Euler(float x, float y, float z); public static Quaternion Euler(Vector3 angles);
    /// Turned around one axis.
    public static Quaternion AngleAxis(float angle, Vector3 axis);
    /// Looking into this direction.
    public static Quaternion LookRotation(Vector3 forward); public static Quaternion LookRotation(Vector3 forward, Vector3 up); public static Quaternion FromToRotation(Vector3 from, Vector3 to);
    public static Quaternion Lerp(Quaternion a, Quaternion b, float t); public static Quaternion Slerp(Quaternion a, Quaternion b, float t); public static Quaternion SlerpUnclamped(Quaternion a, Quaternion b, float t);
    /// Turns towards the target by at most this many degrees.
    public static Quaternion RotateTowards(Quaternion from, Quaternion to, float maxDegrees);
    public static float Angle(Quaternion a, Quaternion b); public static float Dot(Quaternion a, Quaternion b); public static Quaternion Inverse(Quaternion rotation);
    /// Turns first by b, then by a. With a Vector3: turns that direction.
    public static Quaternion operator *(Quaternion a, Quaternion b); public static Vector3 operator *(Quaternion rotation, Vector3 point); public static bool operator ==(Quaternion a, Quaternion b); public static bool operator !=(Quaternion a, Quaternion b);
  }
  /// Moves, turns and stretches points, all at once.
  public struct Matrix4x4 {
    public static Matrix4x4 identity { get; } public static Matrix4x4 zero { get; }
    public static Matrix4x4 TRS(Vector3 position, Quaternion rotation, Vector3 scale); public static Matrix4x4 Translate(Vector3 vector); public static Matrix4x4 Scale(Vector3 vector); public static Matrix4x4 Rotate(Quaternion rotation);
    public float this[int row, int column] { get; set; } public Matrix4x4 inverse { get; } public bool isIdentity { get; }
    public Vector3 MultiplyPoint(Vector3 point); public Vector3 MultiplyPoint3x4(Vector3 point); public Vector3 MultiplyVector(Vector3 vector); public bool Equals(object other); public string ToString();
    public static Matrix4x4 operator *(Matrix4x4 a, Matrix4x4 b); public static bool operator ==(Matrix4x4 a, Matrix4x4 b); public static bool operator !=(Matrix4x4 a, Matrix4x4 b);
  }
  /// Maths for games.
  public static class Mathf {
    public const float PI = 3.14159274f; public const float Infinity = 1f / 0f; public const float NegativeInfinity = -1f / 0f; public const float Epsilon = 1.401298E-45f;
    /// Degrees times this are radians, which Sin and Cos need.
    public const float Deg2Rad = 0.0174532924f; public const float Rad2Deg = 57.29578f;
    [Inline("$M.sin($1)")] public static float Sin(float radians); [Inline("$M.cos($1)")] public static float Cos(float radians); [Inline("$M.tan($1)")] public static float Tan(float radians); [Inline("$M.asin($1)")] public static float Asin(float f); [Inline("$M.acos($1)")] public static float Acos(float f); [Inline("$M.atan($1)")] public static float Atan(float f); [Inline("$M.atan2($1,$2)")] public static float Atan2(float y, float x);
    [Inline("$M.sqrt($1)")] public static float Sqrt(float f); [Inline("$M.pow($1,$2)")] public static float Pow(float f, float p); [Inline("$M.exp($1)")] public static float Exp(float power); public static float Log(float f); public static float Log(float f, float p); public static float Log10(float f);
    [Inline("$M.abs($1)")] public static int Abs(int value); [Inline("$M.abs($1)")] public static float Abs(float f);
    [Inline("$M.min($1,$2)")] public static int Min(int a, int b); [Inline("$M.min($1,$2)")] public static float Min(float a, float b); [Inline("$x.Mathf.Min(...$1)")] public static int Min(params int[] values); [Inline("$x.Mathf.Min(...$1)")] public static float Min(params float[] values);
    [Inline("$M.max($1,$2)")] public static int Max(int a, int b); [Inline("$M.max($1,$2)")] public static float Max(float a, float b); [Inline("$x.Mathf.Max(...$1)")] public static int Max(params int[] values); [Inline("$x.Mathf.Max(...$1)")] public static float Max(params float[] values);
    [Inline("$M.floor($1)")] public static float Floor(float f); [Inline("$M.ceil($1)")] public static float Ceil(float f); public static float Round(float f); public static int FloorToInt(float f); public static int CeilToInt(float f); public static int RoundToInt(float f);
    /// 1, or -1 for numbers below 0.
    public static float Sign(float f);
    /// Keeps a number between two others.
    public static int Clamp(int value, int min, int max); public static float Clamp(float value, float min, float max);
    /// Keeps a number between 0 and 1.
    public static float Clamp01(float value);
    /// A number between a and b: 0 is a, 1 is b, 0.5 is the middle.
    public static float Lerp(float a, float b, float t); public static float LerpUnclamped(float a, float b, float t); public static float LerpAngle(float a, float b, float t);
    /// Where a number is between a and b, from 0 to 1.
    public static float InverseLerp(float a, float b, float value); public static float SmoothStep(float from, float to, float t);
    /// A step towards the target that never goes past it.
    public static float MoveTowards(float current, float target, float maxStep); public static float MoveTowardsAngle(float current, float target, float maxStep);
    /// Starts again at 0 after 'length', like a clock.
    public static float Repeat(float t, float length);
    /// Goes up to 'length', back to 0, and so on.
    public static float PingPong(float t, float length);
    /// The shortest way from one angle to another, in degrees.
    public static float DeltaAngle(float current, float target);
    /// Whether two numbers are as good as equal.
    public static bool Approximately(float a, float b);
    /// Moves softly towards a target. Keep 'velocity' in a variable of your own.
    public static float SmoothDamp(float current, float target, ref float velocity, float smoothTime); public static float SmoothDamp(float current, float target, ref float velocity, float smoothTime, float maxSpeed); public static float SmoothDamp(float current, float target, ref float velocity, float smoothTime, float maxSpeed, float deltaTime);
    public static float SmoothDampAngle(float current, float target, ref float velocity, float smoothTime); public static float SmoothDampAngle(float current, float target, ref float velocity, float smoothTime, float maxSpeed); public static float SmoothDampAngle(float current, float target, ref float velocity, float smoothTime, float maxSpeed, float deltaTime);
    /// Smooth random hills from 0 to 1. The same place always gives the same number.
    public static float PerlinNoise(float x, float y);
    public static bool IsPowerOfTwo(int value); public static int NextPowerOfTwo(int value);
  }
  /// Numbers by chance.
  public static class Random {
    /// A number between min and max. For whole numbers, max itself never comes: Range(1, 7) is a dice.
    public static float Range(float min, float max); [JS("RangeInt")] public static int Range(int min, int max);
    /// From 0 to 1.
    public static float value { get; }
    public static Vector3 onUnitSphere { get; } public static Vector3 insideUnitSphere { get; } public static Vector2 insideUnitCircle { get; } public static Quaternion rotation { get; } [JS("rotation")] public static Quaternion rotationUniform { get; }
    public static Color ColorHSV(); public static Color ColorHSV(float hueMin, float hueMax); public static Color ColorHSV(float hueMin, float hueMax, float saturationMin, float saturationMax); public static Color ColorHSV(float hueMin, float hueMax, float saturationMin, float saturationMax, float valueMin, float valueMax);
    /// After this, the same seed always gives the same numbers.
    public static void InitState(int seed);
  }
  /// Smooth random numbers, for hills and caves. The same seed always gives the same ones. All results are between -1 and 1.
  public class Noise {
    public Noise(); public Noise(int seed);
    public float Simplex2(float x, float y); public float Simplex3(float x, float y, float z);
    /// Several layers of noise, each finer and weaker than the one before.
    public float Fractal2(float x, float y, int octaves, float lacunarity = 2, float gain = 0.5f); public float Fractal3(float x, float y, float z, int octaves, float lacunarity = 2, float gain = 0.5f);
    /// Sharp mountain ridges.
    public float Ridged2(float x, float y, int octaves, float lacunarity = 2, float gain = 0.5f);
    /// Noise for a whole chunk at once, which is much quicker. Read it with chunk.Index(x, y, z). Keep the scales below 0.1.
    public float[] ForChunk(VoxelChunk chunk, float scale); public float[] ForChunk(VoxelChunk chunk, float scale, float verticalScale, int octaves = 1);
    /// A number from 0 to 1 that belongs to this place, for things like "is there a tree here?".
    public static float Hash(int x, int y, int z = 0);
  }
  /// A line that starts somewhere and goes on in one direction.
  public struct Ray { public Vector3 origin, direction; public Ray(Vector3 origin, Vector3 direction); public Vector3 GetPoint(float distance); public string ToString(); }
  /// An endless flat surface.
  public struct Plane {
    public Vector3 normal; public float distance; public Plane(Vector3 normal, Vector3 point); public Plane(Vector3 normal, float distance);
    public float GetDistanceToPoint(Vector3 point); public bool GetSide(Vector3 point); public bool Raycast(Ray ray, out float enter);
  }
  /// A box along the axes that something fits into.
  public struct Bounds {
    public Vector3 center, extents; public Vector3 size { get; set; } public Vector3 min { get; } public Vector3 max { get; }
    public Bounds(Vector3 center, Vector3 size); public void SetMinMax(Vector3 min, Vector3 max); public void Encapsulate(Vector3 point); public void Encapsulate(Bounds bounds); public void Expand(float amount);
    public bool Contains(Vector3 point); public bool Intersects(Bounds other); public Vector3 ClosestPoint(Vector3 point); public bool IntersectRay(Ray ray); public bool IntersectRay(Ray ray, out float distance);
  }
  /// A rectangle, for example on the screen. For OnGUI, y counts from the top.
  public struct Rect {
    public float x, y, width, height; public float xMin { get; set; } public float yMin { get; set; } public float xMax { get; set; } public float yMax { get; set; }
    public Vector2 center { get; set; } public Vector2 position { get; set; } public Vector2 size { get; set; } public Vector2 min { get; set; } public Vector2 max { get; set; } public static Rect zero { get; }
    public Rect(float x, float y, float width, float height); [JS("$FromParts")] public Rect(Vector2 position, Vector2 size); public static Rect MinMaxRect(float xMin, float yMin, float xMax, float yMax);
    public void Set(float x, float y, float width, float height); public bool Contains(Vector2 point); public bool Contains(Vector3 point); public bool Overlaps(Rect other); public bool Equals(object other); public string ToString();
    public static bool operator ==(Rect a, Rect b); public static bool operator !=(Rect a, Rect b);
  }
  /// A colour: red, green, blue and how solid it is, each from 0 to 1.
  public struct Color {
    public float r, g, b, a;
    public Color(float r, float g, float b); public Color(float r, float g, float b, float a);
    public static Color white { get; } public static Color black { get; } public static Color gray { get; } public static Color grey { get; } public static Color red { get; } public static Color green { get; } public static Color blue { get; } public static Color yellow { get; } public static Color cyan { get; } public static Color magenta { get; } public static Color clear { get; }
    public float grayscale { get; } public float maxColorComponent { get; } public bool Equals(object other); public string ToString();
    /// A colour between a and b.
    public static Color Lerp(Color a, Color b, float t); public static Color LerpUnclamped(Color a, Color b, float t);
    /// From hue, saturation and brightness.
    public static Color HSVToRGB(float h, float s, float v); public static void RGBToHSV(Color color, out float h, out float s, out float v);
    public static Color operator +(Color a, Color b); public static Color operator -(Color a, Color b); public static Color operator *(Color a, Color b); public static Color operator *(Color a, float b); public static Color operator *(float a, Color b); public static Color operator /(Color a, float b);
    public static bool operator ==(Color a, Color b); public static bool operator !=(Color a, Color b);
  }
  /// A colour with numbers from 0 to 255.
  public struct Color32 {
    public byte r, g, b, a; public Color32(byte r, byte g, byte b, byte a); public static Color32 Lerp(Color32 a, Color32 b, float t); public bool Equals(object other); public string ToString();
    public static implicit operator Color(Color32 c); public static implicit operator Color32(Color c);
  }
  /// Colours as text, such as #FF8800.
  public static class ColorUtility { public static bool TryParseHtmlString(string text, out Color color); public static string ToHtmlStringRGB(Color color); public static string ToHtmlStringRGBA(Color color); }
  /// A choice of layers, for cameras and rays.
  public struct LayerMask {
    public int value { get; set; }
    /// The number of a layer, or -1.
    public static int NameToLayer(string layerName); public static string LayerToName(int layer);
    /// The layers with these names: LayerMask.GetMask("Ground", "Wall").
    [Inline("$x.LayerMask.GetMask(...$1)")] public static int GetMask(params string[] layerNames);
    [Inline("$1.value")] public static implicit operator int(LayerMask mask); [JS("op_Implicit_LayerMask")] public static implicit operator LayerMask(int mask);
  }

  // --- what can be seen --------------------------------------------------------------------------------------------------------------------------

  /// Shows the scene from where it is. The first one that is switched on and has the tag MainCamera is Camera.main.
  public class Camera : Behaviour {
    /// The camera with the tag MainCamera.
    public static Camera main { get; } public static Camera[] allCameras { get; } public static int allCamerasCount { get; }
    /// How much it sees from top to bottom, in degrees.
    public float fieldOfView { get; set; }
    /// Nothing closer than this is shown, and nothing further away than farClipPlane.
    public float nearClipPlane { get; set; } public float farClipPlane { get; set; }
    /// Without perspective: things far away look as large as near ones.
    public bool orthographic { get; set; } public float orthographicSize { get; set; }
    /// What is behind everything: the sky or one colour.
    public CameraClearFlags clearFlags { get; set; } public Color backgroundColor;
    /// The layers it shows.
    public int cullingMask { get; set; }
    /// Cameras with a higher number draw later, over the others.
    public float depth { get; set; }
    /// The part of the screen it uses, from 0 to 1.
    public Rect rect; public Rect pixelRect { get; } public int pixelWidth { get; } public int pixelHeight { get; } public float aspect { get; }
    /// From a place in the world to one on the screen, counted from the bottom left. z is how far away it is.
    public Vector3 WorldToScreenPoint(Vector3 position); public Vector3 WorldToViewportPoint(Vector3 position); public Vector3 ScreenToWorldPoint(Vector3 position); public Vector3 ViewportToWorldPoint(Vector3 position); public Vector3 ScreenToViewportPoint(Vector3 position);
    /// A ray through a place on the screen: camera.ScreenPointToRay(Input.mousePosition).
    public Ray ScreenPointToRay(Vector3 position); public Ray ViewportPointToRay(Vector3 position);
  }
  /// What a camera paints before everything else.
  public enum CameraClearFlags { Skybox = 1, SolidColor = 2, Depth = 3, Nothing = 4 }

  /// A lamp or the sun.
  public class Light : Behaviour {
    public LightType type { get; set; } public Color color; public float intensity { get; set; }
    /// How far it reaches. Directional lights reach everything.
    public float range { get; set; }
    /// How wide the cone of a spot light is, in degrees.
    public float spotAngle { get; set; } public float innerSpotAngle { get; set; }
    public LightShadows shadows { get; set; } public float shadowStrength { get; set; } public int cullingMask { get; set; }
  }
  /// The shape of the light: a cone, the same everywhere, or in all directions.
  public enum LightType { Spot = 0, Directional = 1, Point = 2 }
  /// Whether things throw shadows in this light.
  public enum LightShadows { None = 0, Hard = 1, Soft = 2 }

  /// Which shape an object has.
  public class MeshFilter : Component {
    /// The shape as it is in the file. Changing it changes every object that uses it.
    public Mesh sharedMesh { get; set; }
    /// A copy of the shape for this object alone.
    public Mesh mesh { get; set; }
  }
  /// Something that can be seen.
  public class Renderer : Behaviour {
    /// The material of this object alone. The first time, it makes a copy.
    public Material material { get; set; } public Material[] materials { get; set; }
    /// The material as it is in the file. Changing it changes every object that uses it.
    public Material sharedMaterial { get; set; } public Material[] sharedMaterials { get; set; }
    public ShadowCastingMode shadowCastingMode { get; set; } public bool receiveShadows { get; set; }
    /// For things one can see through: higher numbers are drawn later.
    public int sortingOrder { get; set; }
    /// The box around it, in the world.
    public Bounds bounds { get; } public bool isVisible { get; }
  }
  /// Shows the shape of the MeshFilter, with one material for each of its parts.
  public class MeshRenderer : Renderer { }
  /// Whether something throws a shadow.
  public enum ShadowCastingMode { Off = 0, On = 1, TwoSided = 2, ShadowsOnly = 3 }

  /// What a surface looks like.
  public class Material : Object {
    public Material(); public Material(Material source); public Material(Shader shader);
    public Color color; public Texture mainTexture { get; set; }
    /// How often the picture fits on the surface, and how far it is moved.
    public Vector2 mainTextureScale; public Vector2 mainTextureOffset;
    public RenderMode mode { get; set; }
    /// How much it looks like metal, and how smooth it is, from 0 to 1.
    public float metallic { get; set; } public float smoothness { get; set; }
    /// Light that it gives itself.
    public Color emission; public float emissionIntensity { get; set; } public Texture emissionMap { get; set; }
    /// A picture of small bumps.
    public Texture normalMap { get; set; } public float normalStrength { get; set; }
    /// For Cutout: parts of the picture that are less solid than this are holes.
    public float cutoff { get; set; }
    /// Shows the plain colour, without light and shadow.
    public bool unlit { get; set; } public bool doubleSided { get; set; }
    public Shader shader { get; set; }
    /// The same by the names that Unity's Standard shader uses: _Color, _MainTex, _Metallic, _Glossiness, _EmissionColor…
    public void SetColor(string name, Color value); public Color GetColor(string name); public void SetFloat(string name, float value); public float GetFloat(string name); public void SetTexture(string name, Texture value); public Texture GetTexture(string name);
    public bool HasProperty(string name); public void EnableKeyword(string keyword); public void DisableKeyword(string keyword);
  }
  /// How see-through a material is. Cutout: with holes. Additive: like light.
  public enum RenderMode { Opaque = 0, Cutout = 1, Transparent = 2, Additive = 3 }
  /// The program that draws a material. There is one for everything, so all names give the same.
  public class Shader : Object { public static Shader Find(string name); }

  /// A shape made of triangles.
  public class Mesh : Object {
    public Mesh();
    /// The corners. Reading gives a copy, so change it and write it back.
    public Vector3[] vertices { get; set; }
    /// Three numbers of corners for each triangle, clockwise when seen from the front.
    public int[] triangles { get; set; }
    /// The place on the picture for each corner, from 0 to 1.
    public Vector2[] uv { get; set; }
    /// Which way the surface looks at each corner. RecalculateNormals works it out.
    public Vector3[] normals { get; set; } public Color[] colors { get; set; }
    public int vertexCount { get; } public Bounds bounds { get; set; }
    /// Parts with a material of their own.
    public int subMeshCount { get; set; } public int[] GetTriangles(int part); public void SetTriangles(int[] triangles, int part); public void SetTriangles(List<int> triangles, int part);
    public void SetVertices(List<Vector3> vertices); public void SetVertices(Vector3[] vertices); public void SetNormals(List<Vector3> normals); public void SetNormals(Vector3[] normals); public void SetUVs(int channel, List<Vector2> uv); public void SetUVs(int channel, Vector2[] uv); public void SetColors(List<Color> colors); public void SetColors(Color[] colors);
    public void Clear(); public void RecalculateNormals(); public void RecalculateBounds();
  }
  /// A picture.
  public class Texture : Object { public int width { get; } public int height { get; } public FilterMode filterMode { get; set; } public TextureWrapMode wrapMode { get; set; } public int anisoLevel { get; set; } }
  /// A picture that scripts can paint. Row 0 is at the bottom.
  public class Texture2D : Texture {
    public Texture2D(int width, int height); public Texture2D(int width, int height, TextureFormat format, bool mipChain);
    public void SetPixel(int x, int y, Color color); public Color GetPixel(int x, int y); public Color GetPixelBilinear(float u, float v); public void SetPixels(Color[] colors); public Color[] GetPixels();
    /// Shows what was painted.
    public void Apply();
    public static Texture2D whiteTexture { get; }
  }
  /// Point: sharp squares. The others are smooth.
  public enum FilterMode { Point = 0, Bilinear = 1, Trilinear = 2 }
  /// What is outside of the picture: the picture again, its edge, or its mirror image.
  public enum TextureWrapMode { Repeat = 0, Clamp = 1, Mirror = 2 }
  /// Kept for scripts from other engines. Pictures always have 4 bytes for each pixel.
  public enum TextureFormat { Alpha8 = 1, RGB24 = 3, RGBA32 = 4, ARGB32 = 5 }

  /// The size of the picture.
  public static class Screen { public static int width { get; } public static int height { get; } public static float dpi { get; } public static Rect safeArea { get; } public static bool fullScreen { get; set; } }
  /// How good, and how slow, the picture is.
  public static class QualitySettings {
    /// Low, Medium and High.
    public static string[] names { get; } public static int GetQualityLevel(); public static void SetQualityLevel(int index); [Inline("$x.QualitySettings.SetQualityLevel($1)")] public static void SetQualityLevel(int index, bool applyExpensiveChanges);
    public static int antiAliasing { get; set; }
  }

  /// Many small pictures: fire, smoke, sparks, rain.
  public class ParticleSystem : Renderer {
    /// How long it goes on, and whether it starts again.
    public float duration { get; set; } public bool looping { get; set; } public bool playOnAwake { get; set; } public ParticleSystemStopAction stopAction { get; set; } public int maxParticles { get; set; }
    /// For each particle: how many seconds it lives, how fast it starts and how large it is.
    public float startLifetime { get; set; } public float startSpeed { get; set; } public float startSize { get; set; } public float endSize { get; set; }
    /// How different they are from each other, from 0 to 1.
    public float lifetimeSpread { get; set; } public float speedSpread { get; set; } public float sizeSpread { get; set; } public float colorSpread { get; set; }
    public Color startColor; public Color endColor; public bool randomRotation { get; set; } public float rotationSpeed { get; set; }
    /// 1: they fall like everything else. 0: they float. Below 0: they rise.
    public float gravityModifier { get; set; } public float drag { get; set; } public float turbulence { get; set; } public ParticleSystemSimulationSpace simulationSpace { get; set; }
    /// How many come in each second, and how many all at once at the start.
    public float rateOverTime { get; set; } public int burstCount { get; set; }
    /// Where they come from.
    public ParticleShape shape { get; set; } public float radius { get; set; } public float angle { get; set; } public Vector3 boxSize;
    /// Whether they bounce off the world.
    public bool collision { get; set; } public float bounce { get; set; }
    /// Longer when faster, for sparks and rain.
    public float stretch { get; set; }
    /// For pictures with several small ones side by side: how many in a row, and whether they play as a film.
    public int pieces { get; set; } public bool animate { get; set; }
    public void Play(); public void Stop(); public void Pause(); public void Clear();
    /// Makes this many now.
    public void Emit(int count);
    public bool IsAlive(); public bool isPlaying { get; } public bool isEmitting { get; } public bool isPaused { get; } public bool isStopped { get; } public int particleCount { get; }
  }
  /// What happens when the last particle is gone.
  public enum ParticleSystemStopAction { None = 0, Disable = 1, Destroy = 2 }
  /// Where particles come from.
  public enum ParticleShape { Point = 0, Cone = 1, Sphere = 2, Box = 3 }
  /// Local: particles move along with the object. World: they stay behind.
  public enum ParticleSystemSimulationSpace { Local = 0, World = 1 }

  // --- physics ---------------------------------------------------------------------------------------------------------------------------------------------------------

  /// Lets an object fall, be pushed and bump into things.
  public class Rigidbody : Component {
    /// In kilograms.
    public float mass { get; set; }
    /// How quickly it gets slower, moving and turning.
    public float linearDamping { get; set; } public float angularDamping { get; set; } public float drag { get; set; } public float angularDrag { get; set; }
    public bool useGravity { get; set; }
    /// Nothing pushes it: it only moves when a script does it.
    public bool isKinematic { get; set; }
    /// Directions in which it can't move or turn.
    public RigidbodyConstraints constraints { get; set; } public bool freezeRotation { get; set; }
    /// How fast it is, in metres per second.
    public Vector3 linearVelocity { get; set; } public Vector3 velocity { get; set; }
    /// How fast it turns, in radians per second.
    public Vector3 angularVelocity { get; set; } public float maxAngularVelocity { get; set; }
    public Vector3 position { get; set; } public Quaternion rotation { get; set; }
    public RigidbodyInterpolation interpolation { get; set; } public CollisionDetectionMode collisionDetectionMode { get; set; }
    public Vector3 centerOfMass { get; set; } public Vector3 worldCenterOfMass { get; } public void ResetCenterOfMass();
    /// Moves a kinematic body so that it pushes others out of its way. Use it in FixedUpdate.
    public void MovePosition(Vector3 position); public void MoveRotation(Quaternion rotation); public void Move(Vector3 position, Quaternion rotation);
    /// Pushes it. Force: a steady push, call it in every FixedUpdate. Impulse: a single hit.
    public void AddForce(Vector3 force, ForceMode mode = ForceMode.Force); [Inline("$0.AddForce(new $x.Vector3($1,$2,$3),$4)")] public void AddForce(float x, float y, float z, ForceMode mode = ForceMode.Force);
    /// Pushes it in its own directions.
    public void AddRelativeForce(Vector3 force, ForceMode mode = ForceMode.Force); [Inline("$0.AddRelativeForce(new $x.Vector3($1,$2,$3),$4)")] public void AddRelativeForce(float x, float y, float z, ForceMode mode = ForceMode.Force);
    /// Makes it turn.
    public void AddTorque(Vector3 torque, ForceMode mode = ForceMode.Force); [Inline("$0.AddTorque(new $x.Vector3($1,$2,$3),$4)")] public void AddTorque(float x, float y, float z, ForceMode mode = ForceMode.Force);
    public void AddRelativeTorque(Vector3 torque, ForceMode mode = ForceMode.Force); [Inline("$0.AddRelativeTorque(new $x.Vector3($1,$2,$3),$4)")] public void AddRelativeTorque(float x, float y, float z, ForceMode mode = ForceMode.Force);
    public void AddForceAtPosition(Vector3 force, Vector3 position, ForceMode mode = ForceMode.Force);
    /// Pushes it away from a place, less the further away it is.
    public void AddExplosionForce(float force, Vector3 position, float radius, float upwards = 0, ForceMode mode = ForceMode.Force);
    public Vector3 GetPointVelocity(Vector3 worldPoint); public Vector3 GetRelativePointVelocity(Vector3 relativePoint);
    /// Things that lie still fall asleep, which saves work.
    public bool IsSleeping(); public void Sleep(); public void WakeUp();
  }
  /// How a push is meant. VelocityChange and Acceleration don't depend on the mass.
  public enum ForceMode { Force = 0, Impulse = 1, VelocityChange = 2, Acceleration = 5 }
  /// Directions in which a body can't move or turn. Put several together with |.
  [Flags] public enum RigidbodyConstraints { None = 0, FreezePositionX = 2, FreezePositionY = 4, FreezePositionZ = 8, FreezePosition = 14, FreezeRotationX = 16, FreezeRotationY = 32, FreezeRotationZ = 64, FreezeRotation = 112, FreezeAll = 126 }
  /// Whether a body moves smoothly between two steps of the physics.
  public enum RigidbodyInterpolation { None = 0, Interpolate = 1 }
  /// Kept for scripts from other engines. Fast bodies never go through walls here.
  public enum CollisionDetectionMode { Discrete = 0, Continuous = 1, ContinuousDynamic = 2, ContinuousSpeculative = 3 }

  /// The shape of an object for the physics.
  public abstract class Collider : Behaviour {
    /// Doesn't stop anything, but tells scripts with OnTriggerEnter what is inside.
    public bool isTrigger { get; set; }
    /// How slippery and how bouncy it is.
    public PhysicsMaterial material { get; set; } public PhysicsMaterial sharedMaterial { get; set; }
    /// The body it belongs to, or null.
    public Rigidbody attachedRigidbody { get; } public Bounds bounds { get; }
    public Vector3 ClosestPoint(Vector3 position); public Vector3 ClosestPointOnBounds(Vector3 position);
    public bool Raycast(Ray ray, out RaycastHit hit, float maxDistance);
  }
  /// A box that things bump into.
  public class BoxCollider : Collider { public Vector3 center { get; set; } public Vector3 size { get; set; } }
  /// A ball that things bump into.
  public class SphereCollider : Collider { public Vector3 center { get; set; } public float radius { get; set; } }
  /// A tube with round ends that things bump into. direction: 0 is along x, 1 along y, 2 along z.
  public class CapsuleCollider : Collider { public Vector3 center { get; set; } public float radius { get; set; } public float height { get; set; } public int direction { get; set; } }
  /// The exact shape of a mesh. For things that stand still.
  public class MeshCollider : Collider { public Mesh sharedMesh { get; set; } }
  /// How slippery and how bouncy something is.
  public class PhysicsMaterial : Object {
    public PhysicsMaterial(); public PhysicsMaterial(string name);
    public float dynamicFriction { get; set; } public float staticFriction { get; set; } public float bounciness { get; set; } public PhysicsMaterialCombine frictionCombine { get; set; } public PhysicsMaterialCombine bounceCombine { get; set; }
  }
  /// What counts when two materials touch.
  public enum PhysicsMaterialCombine { Average = 0, Multiply = 1, Minimum = 2, Maximum = 3 }

  /// Moves a player or an enemy through the world: along walls, up stairs and slopes.
  public class CharacterController : Collider {
    public Vector3 center { get; set; } public float radius { get; set; } public float height { get; set; }
    /// The steepest slope it can walk up, in degrees, and the highest step.
    public float slopeLimit { get; set; } public float stepOffset { get; set; } public float skinWidth { get; set; } public float minMoveDistance { get; set; }
    /// Whether it stood on something after the last Move.
    public bool isGrounded { get; } public CollisionFlags collisionFlags { get; } public Vector3 velocity { get; }
    /// Moves it by this much: speed * Time.deltaTime. Gravity is up to you.
    public CollisionFlags Move(Vector3 motion);
    /// Moves it at this speed, with gravity.
    public bool SimpleMove(Vector3 speed);
  }
  /// Where a character touched something.
  [Flags] public enum CollisionFlags { None = 0, Sides = 1, Above = 2, Below = 4 }

  /// What OnCollisionEnter is told about a collision.
  public class Collision {
    /// The other collider, its body and its object.
    public Collider collider { get; } public Rigidbody rigidbody { get; } public GameObject gameObject { get; } public Transform transform { get; }
    /// How fast they came together.
    public readonly Vector3 relativeVelocity; public readonly Vector3 impulse;
    /// The places where they touch.
    public ContactPoint[] contacts { get; } public int contactCount { get; } public ContactPoint GetContact(int index);
  }
  /// A place where two things touch.
  public struct ContactPoint { public Vector3 point, normal, impulse; public float separation; public Collider thisCollider { get; } public Collider otherCollider { get; } }
  /// What OnControllerColliderHit is told.
  public class ControllerColliderHit {
    public CharacterController controller { get; } public Collider collider { get; } public Rigidbody rigidbody { get; } public GameObject gameObject { get; } public Transform transform { get; }
    public Vector3 point, normal, moveDirection; public float moveLength;
  }
  /// What a ray hit.
  public struct RaycastHit {
    /// Where, how the surface is turned there, and how far away it is.
    public Vector3 point, normal; public float distance;
    public Collider collider { get; set; } public Rigidbody rigidbody { get; } public Transform transform { get; } public int triangleIndex { get; }
    /// In a block world: which block.
    public Vector3Int block;
  }
  /// Asks the physics what is where.
  public static class Physics {
    public const int DefaultRaycastLayers = -5; public const int IgnoreRaycastLayer = 4; public const int AllLayers = -1;
    /// How strongly everything falls: (0, -9.81, 0).
    public static Vector3 gravity { get; set; } public static bool queriesHitTriggers { get; set; }
    /// Sends out a ray and says whether it hits something. The version with 'out' tells what.
    [Inline("$x.Physics.Raycast($1,$2,null,$3,$4,$5)")] public static bool Raycast(Vector3 origin, Vector3 direction, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static bool Raycast(Vector3 origin, Vector3 direction, out RaycastHit hit, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    [Inline("$x.Physics.RaycastRay($1,null,$2,$3,$4)")] public static bool Raycast(Ray ray, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    [JS("RaycastRay")] public static bool Raycast(Ray ray, out RaycastHit hit, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    /// Everything on the way of a ray, the nearest first.
    public static RaycastHit[] RaycastAll(Vector3 origin, Vector3 direction, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    [JS("RaycastAllRay")] public static RaycastHit[] RaycastAll(Ray ray, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static int RaycastNonAlloc(Vector3 origin, Vector3 direction, RaycastHit[] results, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    /// Whether something is between two places.
    [Inline("$x.Physics.Linecast($1,$2,null,$3,$4)")] public static bool Linecast(Vector3 start, Vector3 end, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static bool Linecast(Vector3 start, Vector3 end, out RaycastHit hit, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    /// A thick ray: a ball that flies until it hits something.
    public static bool SphereCast(Vector3 origin, float radius, Vector3 direction, out RaycastHit hit, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    [JS("SphereCastRay")] public static bool SphereCast(Ray ray, float radius, out RaycastHit hit, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    [Inline("$x.Physics.SphereCastRay($1,$2,null,$3,$4,$5)")] public static bool SphereCast(Ray ray, float radius, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static RaycastHit[] SphereCastAll(Vector3 origin, float radius, Vector3 direction, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static bool CapsuleCast(Vector3 point1, Vector3 point2, float radius, Vector3 direction, out RaycastHit hit, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    [Inline("$x.Physics.CapsuleCast($1,$2,$3,$4,null,$5,$6,$7)")] public static bool CapsuleCast(Vector3 point1, Vector3 point2, float radius, Vector3 direction, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    /// Every collider that touches a ball, a box or a capsule here.
    public static Collider[] OverlapSphere(Vector3 position, float radius, int layerMask = AllLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static int OverlapSphereNonAlloc(Vector3 position, float radius, Collider[] results, int layerMask = AllLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static Collider[] OverlapBox(Vector3 center, Vector3 halfExtents); public static Collider[] OverlapBox(Vector3 center, Vector3 halfExtents, Quaternion orientation, int layerMask = AllLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static Collider[] OverlapCapsule(Vector3 point0, Vector3 point1, float radius, int layerMask = AllLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    /// Whether anything touches a ball, a box or a capsule here.
    public static bool CheckSphere(Vector3 position, float radius, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static bool CheckBox(Vector3 center, Vector3 halfExtents); public static bool CheckBox(Vector3 center, Vector3 halfExtents, Quaternion orientation, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    public static bool CheckCapsule(Vector3 start, Vector3 end, float radius, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction triggers = QueryTriggerInteraction.UseGlobal);
    /// Lets two layers, or two colliders, go through each other.
    public static void IgnoreLayerCollision(int layer1, int layer2, bool ignore = true); public static bool GetIgnoreLayerCollision(int layer1, int layer2); public static void IgnoreCollision(Collider collider1, Collider collider2, bool ignore = true);
    public static void SyncTransforms();
  }
  /// Whether triggers count for a ray.
  public enum QueryTriggerInteraction { UseGlobal = 0, Ignore = 1, Collide = 2 }

  // --- keyboard and mouse --------------------------------------------------------------------------------------------------------------------------------------------------------------

  /// What the player presses.
  public static class Input {
    /// Whether a key is held down.
    public static bool GetKey(KeyCode key); public static bool GetKey(string name);
    /// Whether it went down in this frame, or came up. Ask in Update.
    public static bool GetKeyDown(KeyCode key); public static bool GetKeyDown(string name); public static bool GetKeyUp(KeyCode key); public static bool GetKeyUp(string name);
    /// 0 is the left button of the mouse, 1 the right one, 2 the middle one.
    public static bool GetMouseButton(int button); public static bool GetMouseButtonDown(int button); public static bool GetMouseButtonUp(int button);
    /// "Horizontal" (A, D), "Vertical" (W, S), "Mouse X", "Mouse Y" or "Mouse ScrollWheel": from -1 to 1, and more for the mouse.
    public static float GetAxis(string axisName);
    /// The same without getting softly faster and slower: -1, 0 or 1 for keys.
    public static float GetAxisRaw(string axisName);
    /// "Fire1", "Fire2", "Fire3", "Jump", "Submit" or "Cancel".
    public static bool GetButton(string buttonName); public static bool GetButtonDown(string buttonName); public static bool GetButtonUp(string buttonName);
    /// Where the mouse is, counted from the bottom left of the screen.
    public static Vector3 mousePosition { get; } public static Vector3 mousePositionDelta { get; } public static Vector2 mouseScrollDelta { get; } public static bool mousePresent { get; }
    public static bool anyKey { get; } public static bool anyKeyDown { get; }
    /// The letters typed in this frame.
    public static string inputString { get; } public static void ResetInputAxes();
  }
  /// The arrow of the mouse. Locked hides it and keeps it in the middle, for looking around.
  public static class Cursor { public static CursorLockMode lockState { get; set; } public static bool visible { get; set; } }
  /// Whether the arrow can move freely.
  public enum CursorLockMode { None = 0, Locked = 1, Confined = 2 }
  /// The keys of the keyboard and the buttons of the mouse.
  public enum KeyCode {
    None = 0, Backspace = 8, Tab = 9, Clear = 12, Return = 13, Pause = 19, Escape = 27, Space = 32, Exclaim = 33, DoubleQuote = 34, Hash = 35, Dollar = 36, Percent = 37, Ampersand = 38, Quote = 39,
    LeftParen = 40, RightParen = 41, Asterisk = 42, Plus = 43, Comma = 44, Minus = 45, Period = 46, Slash = 47, Alpha0 = 48, Alpha1 = 49, Alpha2 = 50, Alpha3 = 51, Alpha4 = 52, Alpha5 = 53, Alpha6 = 54,
    Alpha7 = 55, Alpha8 = 56, Alpha9 = 57, Colon = 58, Semicolon = 59, Less = 60, Equals = 61, Greater = 62, Question = 63, At = 64, LeftBracket = 91, Backslash = 92, RightBracket = 93, Caret = 94,
    Underscore = 95, BackQuote = 96, A = 97, B = 98, C = 99, D = 100, E = 101, F = 102, G = 103, H = 104, I = 105, J = 106, K = 107, L = 108, M = 109, N = 110, O = 111, P = 112, Q = 113, R = 114, S = 115,
    T = 116, U = 117, V = 118, W = 119, X = 120, Y = 121, Z = 122, Delete = 127, Keypad0 = 256, Keypad1 = 257, Keypad2 = 258, Keypad3 = 259, Keypad4 = 260, Keypad5 = 261, Keypad6 = 262, Keypad7 = 263,
    Keypad8 = 264, Keypad9 = 265, KeypadPeriod = 266, KeypadDivide = 267, KeypadMultiply = 268, KeypadMinus = 269, KeypadPlus = 270, KeypadEnter = 271, KeypadEquals = 272, UpArrow = 273, DownArrow = 274,
    RightArrow = 275, LeftArrow = 276, Insert = 277, Home = 278, End = 279, PageUp = 280, PageDown = 281, F1 = 282, F2 = 283, F3 = 284, F4 = 285, F5 = 286, F6 = 287, F7 = 288, F8 = 289, F9 = 290,
    F10 = 291, F11 = 292, F12 = 293, F13 = 294, F14 = 295, F15 = 296, Numlock = 300, CapsLock = 301, ScrollLock = 302, RightShift = 303, LeftShift = 304, RightControl = 305, LeftControl = 306,
    RightAlt = 307, LeftAlt = 308, RightMeta = 309, LeftMeta = 310, LeftWindows = 311, RightWindows = 312, AltGr = 313, Menu = 319, Mouse0 = 323, Mouse1 = 324, Mouse2 = 325, Mouse3 = 326, Mouse4 = 327,
    Mouse5 = 328, Mouse6 = 329
  }

  // --- on the screen --------------------------------------------------------------------------------------------------------------------------------------------------------------------------

  /// Something flat on the screen. Sizes are for a screen of 1280 x 720 and grow with it.
  public abstract class Graphic : Behaviour {
    /// The corner, edge or middle of the screen that it holds on to.
    public TextAnchor anchor { get; set; }
    /// How far it is from there. y goes up.
    public Vector2 position; public Vector2 size; public Color color;
    /// Higher numbers are in front.
    public int order { get; set; }
  }
  /// Words on the screen.
  public class Text : Graphic {
    /// May contain <b>, <i>, <size=30> and <color=red>.
    public string text { get; set; }
    public Font font { get; set; } public int fontSize { get; set; } public FontStyle fontStyle { get; set; } public TextAnchor alignment { get; set; } public bool wrap { get; set; } public bool shadow { get; set; }
  }
  /// A picture or a coloured rectangle on the screen.
  public class Image : Graphic {
    public Texture texture { get; set; } public bool preserveAspect { get; set; }
    /// How much of it is shown, from 0 to 1. Good for health bars.
    public float fillAmount { get; set; } public FillMethod fillMethod { get; set; }
    /// Whether it catches clicks.
    public bool raycastTarget { get; set; }
  }
  /// Can be clicked, and then calls methods of your scripts.
  public class Button : Graphic {
    public string text { get; set; } public Color textColor; public Font font { get; set; } public int fontSize { get; set; } public FontStyle fontStyle { get; set; } public Texture texture { get; set; } public bool interactable { get; set; }
    /// What happens on a click: button.onClick.AddListener(StartGame).
    public UnityEvent onClick { get; set; }
  }
  /// From which side a picture is filled.
  public enum FillMethod { Horizontal = 0, Vertical = 1 }
  /// Thick, slanted or both.
  public enum FontStyle { Normal = 0, Bold = 1, Italic = 2, BoldAndItalic = 3 }
  /// Nine places: the corners, the edges and the middle.
  public enum TextAnchor { UpperLeft = 0, UpperCenter = 1, UpperRight = 2, MiddleLeft = 3, MiddleCenter = 4, MiddleRight = 5, LowerLeft = 6, LowerCenter = 7, LowerRight = 8 }
  /// A font of the project.
  public class Font : Object { public static Font CreateDynamicFontFromOSFont(string name, int size); }
  /// Knows what the mouse is on.
  public class EventSystem {
    public static EventSystem current { get; }
    /// Whether the mouse is on a button or picture, so that a click isn't meant for the world.
    public bool IsPointerOverGameObject();
  }

  /// A method that something calls back.
  public delegate void UnityAction();
  /// A method that something calls back with a value.
  public delegate void UnityAction<T0>(T0 arg0);
  /// A method that something calls back with two values.
  public delegate void UnityAction<T0, T1>(T0 arg0, T1 arg1);
  /// A method that something calls back with three values.
  public delegate void UnityAction<T0, T1, T2>(T0 arg0, T1 arg1, T2 arg2);
  /// Calls methods that are chosen in the Inspector or added by scripts.
  [Ctor] public class UnityEvent {
    public void AddListener(UnityAction call); public void RemoveListener(UnityAction call); public void RemoveAllListeners(); public void Invoke();
    /// What was chosen in the Inspector.
    public int GetPersistentEventCount(); public Object GetPersistentTarget(int index); public string GetPersistentMethodName(int index);
  }
  /// An event with a value.
  [Ctor] public class UnityEvent<T0> { public void AddListener(UnityAction<T0> call); public void RemoveListener(UnityAction<T0> call); public void RemoveAllListeners(); public void Invoke(T0 arg0); public int GetPersistentEventCount(); }
  /// An event with two values.
  [Ctor] public class UnityEvent<T0, T1> { public void AddListener(UnityAction<T0, T1> call); public void RemoveListener(UnityAction<T0, T1> call); public void RemoveAllListeners(); public void Invoke(T0 arg0, T1 arg1); public int GetPersistentEventCount(); }
  /// An event with three values.
  [Ctor] public class UnityEvent<T0, T1, T2> { public void AddListener(UnityAction<T0, T1, T2> call); public void RemoveListener(UnityAction<T0, T1, T2> call); public void RemoveAllListeners(); public void Invoke(T0 arg0, T1 arg1, T2 arg2); public int GetPersistentEventCount(); }

  /// Buttons, texts and sliders written in code. Use it in OnGUI. y counts from the top of the screen.
  public static class GUI {
    public static Color color; public static Color backgroundColor; public static Color contentColor; public static bool enabled { get; set; } public static bool changed { get; set; } public static int depth { get; set; } public static string tooltip { get; set; } public static GUISkin skin { get; set; }
    /// Moves, turns and stretches everything that is drawn after it.
    public static Matrix4x4 matrix { get; set; }
    public static void Label(Rect position, string text, GUIStyle style = null); public static void Label(Rect position, Texture image, GUIStyle style = null); public static void Label(Rect position, GUIContent content, GUIStyle style = null);
    public static void Box(Rect position, string text, GUIStyle style = null); public static void Box(Rect position, Texture image, GUIStyle style = null); public static void Box(Rect position, GUIContent content, GUIStyle style = null);
    /// Draws a button. True in the moment it is clicked.
    public static bool Button(Rect position, string text, GUIStyle style = null); public static bool Button(Rect position, Texture image, GUIStyle style = null); public static bool Button(Rect position, GUIContent content, GUIStyle style = null);
    /// True as long as it is held down.
    public static bool RepeatButton(Rect position, string text, GUIStyle style = null); public static bool RepeatButton(Rect position, Texture image, GUIStyle style = null); public static bool RepeatButton(Rect position, GUIContent content, GUIStyle style = null);
    /// Something to tick. Keep the result: sound = GUI.Toggle(rect, sound, "Sound").
    public static bool Toggle(Rect position, bool value, string text, GUIStyle style = null); public static bool Toggle(Rect position, bool value, Texture image, GUIStyle style = null); public static bool Toggle(Rect position, bool value, GUIContent content, GUIStyle style = null);
    /// A row of buttons, of which one is chosen.
    public static int Toolbar(Rect position, int selected, string[] texts, GUIStyle style = null); public static int Toolbar(Rect position, int selected, Texture[] images, GUIStyle style = null); public static int SelectionGrid(Rect position, int selected, string[] texts, int xCount, GUIStyle style = null); public static int SelectionGrid(Rect position, int selected, Texture[] images, int xCount, GUIStyle style = null);
    public static float HorizontalSlider(Rect position, float value, float leftValue, float rightValue); public static float HorizontalSlider(Rect position, float value, float leftValue, float rightValue, GUIStyle slider, GUIStyle thumb); public static float VerticalSlider(Rect position, float value, float topValue, float bottomValue); public static float VerticalSlider(Rect position, float value, float topValue, float bottomValue, GUIStyle slider, GUIStyle thumb);
    /// Something to write in. Keep the result: playerName = GUI.TextField(rect, playerName).
    public static string TextField(Rect position, string text); public static string TextField(Rect position, string text, int maxLength); public static string TextField(Rect position, string text, GUIStyle style); public static string TextField(Rect position, string text, int maxLength, GUIStyle style);
    public static string TextArea(Rect position, string text); public static string TextArea(Rect position, string text, int maxLength); public static string TextArea(Rect position, string text, GUIStyle style); public static string TextArea(Rect position, string text, int maxLength, GUIStyle style);
    [Inline("$x.GUI.PasswordField($1,$2,String.fromCharCode($3))")] public static string PasswordField(Rect position, string password, char maskChar); [Inline("$x.GUI.PasswordField($1,$2,String.fromCharCode($3),$4,$5)")] public static string PasswordField(Rect position, string password, char maskChar, int maxLength, GUIStyle style = null);
    public static void DrawTexture(Rect position, Texture image, ScaleMode scaleMode = ScaleMode.StretchToFill, bool alphaBlend = true, float imageAspect = 0); public static void DrawTextureWithTexCoords(Rect position, Texture image, Rect part);
    /// Everything until EndGroup counts from this rectangle's corner, and is cut off outside of it.
    public static void BeginGroup(Rect position); public static void BeginGroup(Rect position, string text, GUIStyle style = null); public static void BeginGroup(Rect position, GUIContent content, GUIStyle style = null); public static void EndGroup();
    /// A window onto something larger. Keep the result.
    public static Vector2 BeginScrollView(Rect position, Vector2 scrollPosition, Rect viewRect); public static void EndScrollView();
    public static void SetNextControlName(string name); public static void FocusControl(string name); public static string GetNameOfFocusedControl();
  }
  /// How a picture fits into a rectangle.
  public enum ScaleMode { StretchToFill = 0, ScaleAndCrop = 1, ScaleToFit = 2 }
  /// Helpers for OnGUI.
  public static class GUIUtility { public static int hotControl { get; set; } public static int keyboardControl { get; set; } public static void ScaleAroundPivot(Vector2 scale, Vector2 pivot); public static void RotateAroundPivot(float angle, Vector2 pivot); }
  /// A text, a picture and a tip together.
  public class GUIContent {
    public GUIContent(); public GUIContent(string text); public GUIContent(Texture image); public GUIContent(string text, string tooltip); public GUIContent(string text, Texture image); public GUIContent(string text, Texture image, string tooltip); public GUIContent(GUIContent source);
    public string text { get; set; } public Texture image { get; set; } public string tooltip { get; set; } public static GUIContent none { get; }
  }
  /// How something in OnGUI looks. Copy one and change it: new GUIStyle(GUI.skin.label) { fontSize = 40 }.
  public class GUIStyle {
    public GUIStyle(); public GUIStyle(GUIStyle other); public static GUIStyle none { get; }
    public string name { get; set; } public Font font { get; set; } public int fontSize { get; set; } public FontStyle fontStyle { get; set; } public TextAnchor alignment { get; set; } public bool wordWrap { get; set; } public bool richText { get; set; } public float fixedWidth { get; set; } public float fixedHeight { get; set; } public Vector2 contentOffset;
    /// Room inside and outside, and the edge of the picture that isn't stretched.
    public RectOffset padding { get; set; } public RectOffset margin { get; set; } public RectOffset border { get; set; }
    /// Colours and pictures: usually, with the mouse on it, pressed, and while typing. The ones with 'on' are for ticked ones.
    public GUIStyleState normal { get; set; } public GUIStyleState hover { get; set; } public GUIStyleState active { get; set; } public GUIStyleState focused { get; set; } public GUIStyleState onNormal { get; set; } public GUIStyleState onHover { get; set; } public GUIStyleState onActive { get; set; } public GUIStyleState onFocused { get; set; }
    public Vector2 CalcSize(GUIContent content); public float CalcHeight(GUIContent content, float width);
    public void Draw(Rect position, string text, bool isHover, bool isActive, bool on, bool hasKeyboardFocus); public void Draw(Rect position, GUIContent content, bool isHover, bool isActive, bool on, bool hasKeyboardFocus);
    [Inline("$x.GUI.skin.GetStyle($1)")] public static implicit operator GUIStyle(string name);
  }
  /// The colour and picture of a style in one situation.
  public class GUIStyleState { public GUIStyleState(); public Color textColor; public Texture2D background { get; set; } }
  /// Four distances from the edges.
  public class RectOffset { public RectOffset(); public RectOffset(int left, int right, int top, int bottom); public int left { get; set; } public int right { get; set; } public int top { get; set; } public int bottom { get; set; } public int horizontal { get; } public int vertical { get; } }
  /// The usual styles for everything in OnGUI.
  public class GUISkin {
    public Font font { get; set; } public GUIStyle label { get; set; } public GUIStyle box { get; set; } public GUIStyle button { get; set; } public GUIStyle toggle { get; set; } public GUIStyle textField { get; set; } public GUIStyle textArea { get; set; } public GUIStyle horizontalSlider { get; set; } public GUIStyle horizontalSliderThumb { get; set; } public GUIStyle verticalSlider { get; set; } public GUIStyle verticalSliderThumb { get; set; } public GUIStyle verticalScrollbar { get; set; } public GUIStyle verticalScrollbarThumb { get; set; }
    public GUIStyle GetStyle(string name); public GUIStyle FindStyle(string name);
  }
  /// What OnGUI is called for: a key, the mouse, or drawing.
  public class Event {
    public static Event current { get; } public EventType type { get; set; } public EventType rawType { get; } public int button { get; } public int clickCount { get; } public KeyCode keyCode { get; } [Inline("($0.character.charCodeAt(0)||0)")] public char character { get; }
    public bool shift { get; } public bool control { get; } public bool alt { get; } public bool isKey { get; } public bool isMouse { get; } public Vector2 mousePosition { get; } public Vector2 delta;
    /// Nobody else gets this event.
    public void Use();
  }
  /// The kinds of events in OnGUI.
  public enum EventType { MouseDown = 0, MouseUp = 1, MouseMove = 2, MouseDrag = 3, KeyDown = 4, KeyUp = 5, ScrollWheel = 6, Repaint = 7, Layout = 8, Used = 12 }

  // --- sound --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

  /// A sound.
  public class AudioClip : Object {
    /// How long it is, in seconds.
    public float length { get; } public int samples { get; } public int channels { get; } public int frequency { get; }
    /// An empty sound to fill with SetData.
    public static AudioClip Create(string name, int lengthSamples, int channels, int frequency, bool stream);
    public bool SetData(float[] data, int offset); public bool GetData(float[] data, int offset); public bool LoadAudioData();
  }
  /// Plays sounds where its object is.
  public class AudioSource : Behaviour {
    public AudioClip clip { get; set; } public bool playOnAwake { get; set; } public bool loop { get; set; } public bool mute { get; set; } public float volume { get; set; }
    /// How fast and high it sounds. 1 is normal.
    public float pitch { get; set; }
    /// -1 is left, 1 is right.
    public float panStereo { get; set; }
    /// 0: everywhere the same. 1: it comes from its place and is quieter further away.
    public float spatialBlend { get; set; } public float minDistance { get; set; } public float maxDistance { get; set; } public AudioRolloffMode rolloffMode { get; set; }
    public bool isPlaying { get; } public float time { get; set; }
    public void Play(); public void Stop(); public void Pause(); public void UnPause();
    /// Plays a sound next to the ones that are playing already. Good for shots and steps.
    public void PlayOneShot(AudioClip clip, float volumeScale = 1);
    /// Plays a sound at a place, without needing an object.
    public static void PlayClipAtPoint(AudioClip clip, Vector3 position, float volume = 1);
  }
  /// Sounds are heard from here. Usually it is on the camera.
  public class AudioListener : Behaviour { public static float volume { get; set; } public static bool pause { get; set; } }
  /// How a sound gets quieter with distance.
  public enum AudioRolloffMode { Logarithmic = 0, Linear = 1 }
  /// A sound made of numbers instead of a recording. The sound editor makes them.
  public class SoundRecipe : AudioClip {
    public Wave wave { get; set; } public float tone { get; set; } public float slide { get; set; } public float slideTime { get; set; } public float jump { get; set; } public float jumpTime { get; set; } public float vibrato { get; set; } public float vibratoSpeed { get; set; } public float duty { get; set; } public float thick { get; set; } public float noise { get; set; }
    public float attack { get; set; } public float hold { get; set; } public float decay { get; set; } public float punch { get; set; } public float lowPass { get; set; } public float lowPassEnd { get; set; } public float resonance { get; set; } public float highPass { get; set; } public float voice { get; set; } public float vowel { get; set; } public float vowelEnd { get; set; }
    public float tremolo { get; set; } public float tremoloSpeed { get; set; } public float crush { get; set; } public float echo { get; set; } public float echoTime { get; set; } public float volume { get; set; } public bool seamless { get; set; } public int seed { get; set; } public float variation { get; set; }
  }
  /// The basic sound of a recipe.
  public enum Wave { Sine = 0, Square = 1, Triangle = 2, Saw = 3, Noise = 4 }

  // --- worlds made of blocks -----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

  /// A world of blocks. It loads around the main camera; a VoxelGenerator on the same object makes the land.
  public class VoxelWorld : Renderer {
    /// The kinds of blocks there are.
    public BlockSet blocks { get; set; }
    /// How far one can see, in chunks of 16 blocks.
    public int viewDistance { get; set; }
    /// The number that decides what the land looks like.
    public int seed { get; set; } public bool fadeAtEdge { get; set; } public float loadTime { get; set; } public bool previewInEditor { get; set; }
    /// How many blocks high it is: 128.
    public int height { get; }
    /// The number of the block at a place. 0 is air.
    public int GetBlock(int x, int y, int z); public int GetBlock(Vector3Int position);
    /// Changes a block. False if this part of the world isn't loaded.
    public bool SetBlock(int x, int y, int z, int block); public bool SetBlock(Vector3Int position, int block);
    /// The first free height above the ground here, looking down from the sky.
    public int GetHeight(int x, int z);
    /// Light at a place, from 0 to 15: from the sky and from lamps.
    public int GetSkyLight(int x, int y, int z); public int GetSkyLight(Vector3Int position); public int GetBlockLight(int x, int y, int z); public int GetBlockLight(Vector3Int position);
    /// Which block somebody looks at.
    public bool Raycast(Vector3 origin, Vector3 direction, out VoxelHit hit, float maxDistance = 100, bool hitLiquids = false);
    /// Whether the world around this place is there already.
    public bool IsReady(Vector3 position);
    /// How much of the view is loaded, from 0 to 1.
    public float progress { get; }
    /// Loads everything around a place at once.
    public void LoadNow(Vector3 position, int radius);
    /// Forgets all changes and makes the world again.
    public void Regenerate(); public void Regenerate(int seed);
    /// All changed blocks as a text, for PlayerPrefs.
    public string SaveEdits(); public bool LoadEdits(string text);
  }
  /// Makes the land of a block world. Inherit from it, and fill each chunk in Generate.
  public class VoxelGenerator : MonoBehaviour {
    /// Before the first chunk. A good place for new Noise(seed).
    public virtual void Begin(int seed);
    /// Fill the chunk: chunk.SetBlock(x, y, z, block), with x and z from 0 to 15.
    public virtual void Generate(VoxelChunk chunk);
  }
  /// 16 x 16 blocks of the world, from bottom to top.
  public class VoxelChunk {
    /// Its number in the world, and where its first block is.
    public int x { get; } public int z { get; } public int worldX { get; } public int worldZ { get; } public int height { get; }
    /// All blocks, for speed: blocks[chunk.Index(x, y, z)].
    public byte[] blocks { get; } public int Index(int x, int y, int z);
    public int GetBlock(int x, int y, int z);
    /// Blocks outside of the chunk are ignored.
    public void SetBlock(int x, int y, int z, int block);
    /// Fills a box. The second corner is just outside of it.
    public void Fill(int x0, int y0, int z0, int x1, int y1, int z1, int block);
  }
  /// The kinds of blocks of a world. Number 0 is air.
  public class BlockSet : Object {
    public BlockType[] blocks { get; set; } public int Count { get; }
    /// The number of the block with this name, or -1.
    public int Find(string name); public BlockType Get(int block);
    /// Shows what a script changed in the blocks.
    public void Apply();
  }
  /// One kind of block.
  [Serializable] [Ctor] public class BlockType {
    public BlockType();
    public string name { get; set; } public BlockShape shape { get; set; } public BlockRender render { get; set; } public Texture2D top { get; set; } public Texture2D side { get; set; } public Texture2D bottom { get; set; } public bool turnTop { get; set; } public bool hideInside { get; set; }
    public bool solid { get; set; } public bool liquid { get; set; } public int light { get; set; } public int lightLoss { get; set; }
    /// What can be seen on this side: `block.Picture(Vector3Int.up)`. A side without a picture of its own shows another one.
    public Texture2D Picture(Vector3Int side);
    /// For your scripts: how long it takes to break, what is good for it, and what it turns into.
    public float hardness { get; set; } public string tool { get; set; } public string drop { get; set; }
  }
  /// The form of a block.
  public enum BlockShape { Cube = 0, Plant = 1, Torch = 2 }
  /// Whether one can see through a block.
  public enum BlockRender { Opaque = 0, Cutout = 1, Transparent = 2 }
  /// The block that a ray hit.
  public struct VoxelHit {
    public Vector3Int position, normal;
    /// The free place in front of it, for a new block.
    public Vector3Int adjacent { get; }
    public int block; public float distance; public Vector3 point;
  }
}
