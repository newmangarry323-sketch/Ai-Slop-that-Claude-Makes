using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.SceneManagement;

public class Game : MonoBehaviour
{
    public static Game Instance { get; private set; }

    public int score;
    public bool paused;

    [System.Serializable]
    public class Wave { public string name = "Wave"; public int enemies = 3; public Color color = Color.red; }
    public List<Wave> waves = new List<Wave>();

    private int best;
    private GUIStyle big;

    void Awake()
    {
        if (Instance != null && Instance != this) { Destroy(gameObject); return; }
        Instance = this;
        DontDestroyOnLoad(gameObject);
        best = PlayerPrefs.GetInt("best", 0);
        SceneManager.sceneLoaded += OnSceneLoaded;
    }

    void OnEnable() { Enemy.Died += EnemyDied; }
    void OnDisable() { Enemy.Died -= EnemyDied; }
    void OnSceneLoaded(Scene scene, LoadSceneMode mode) { Debug.Log("Loaded " + scene.name + " " + mode); }

    void EnemyDied(Enemy enemy)
    {
        score += 10;
        if (score > best)
        {
            best = score;
            PlayerPrefs.SetInt("best", best);
            PlayerPrefs.Save();
        }
    }

    void Update()
    {
        if (Input.GetKeyDown(KeyCode.Escape))
        {
            paused = !paused;
            Time.timeScale = paused ? 0f : 1f;
            Cursor.lockState = paused ? CursorLockMode.None : CursorLockMode.Locked;
            Cursor.visible = paused;
        }
        if (Input.GetKeyDown(KeyCode.R) && !EventSystem.current.IsPointerOverGameObject())
            SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex);
    }

    void OnGUI()
    {
        if (big == null) big = new GUIStyle(GUI.skin.label) { fontSize = 32, alignment = TextAnchor.UpperCenter };
        big.normal.textColor = Color.white;
        GUI.Label(new Rect(0, 10, Screen.width, 50), "Score " + score + "  Best " + best, big);
        if (paused && GUI.Button(new Rect(Screen.width / 2 - 60, Screen.height / 2 - 20, 120, 40), "Quit"))
            Application.Quit();
    }
}
