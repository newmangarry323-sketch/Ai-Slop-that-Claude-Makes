using System.Collections.Generic;
using System.Linq;
using UnityEngine;

// Lets the tests of Slopcraft Z ask the game's scripts questions, and play it without a keyboard.
public static class Probe {
    static GameManager Game => GameManager.Instance;
    static VoxelWorld World => GameManager.Instance.world;
    static PlayerHands Hands => GameManager.Instance.hands;

    public static void NewGame(int mode, int seed) { GameManager.mode = (GameMode)mode; GameManager.continueSaved = false; GameManager.newSeed = seed; }
    public static void Continue(int mode) { GameManager.mode = (GameMode)mode; GameManager.continueSaved = true; }
    public static string View() => Game.view.ToString();

    // --- things ---
    public static string[] ItemNames() => Items.All.Select(i => i.name).ToArray();
    public static bool IsBlock(string name) => Items.Find(name).kind == ItemKind.Block;
    public static string[] RecipeNames() => Recipes.All.Select(r => r.count + " " + r.item.name + " < " + string.Join(", ", r.needs.Select(n => n.count + " " + n.item.name))).ToArray();
    public static int Give(string name, int count) => Game.bag.Add(Items.Find(name), count);
    public static int Count(string name) => Game.bag.Count(Items.Find(name));
    public static string Bag() => string.Join(", ", Game.bag.slots.Where(s => s.item != null).Select(s => s.count + " " + s.item.name));
    public static string Slot(int i) { Stack s = Game.bag.slots[i]; return s.item == null ? "" : s.count + " " + s.item.name + " used " + s.used + " loaded " + s.loaded; }
    public static void EmptyBag() { for (int i = 0; i < Game.bag.slots.Length; i++) Game.bag.slots[i].Clear(); }
    public static bool Craft(string name) { Recipe r = Recipes.All.First(x => x.item.name == name); return r.Make(Game.bag); }
    /// Puts this into the first slot and takes it in the hand.
    /// In the last slot of the bar, so that things that are picked up don't end up in the hand.
    public static void Hold(string name, int count) { Game.bag.slots[8].Clear(); if (name != "") Game.bag.slots[8].Set(Items.Find(name), count); Hands.Choose(8); }
    public static string Held() => Slot(8);
    public static string LootNames() => string.Join(",", Loot.Names());

    // --- the world ---
    public static string Block(int x, int y, int z) => World.blocks.Get(World.GetBlock(x, y, z)).name;
    public static bool Put(int x, int y, int z, string name) => World.SetBlock(x, y, z, World.blocks.Find(name));
    public static int Height(int x, int z) => World.GetHeight(x, z);
    public static string ZoneName(float x, float z) => Zones.At(x, z).name;
    /// A flat place of stone with nothing on it, high above everything else.
    public static void Arena(int y, int half) { int stone = World.blocks.Find("Stone"); for (int x = -half; x <= half; x++) for (int z = -half; z <= half; z++) World.SetBlock(x, y - 1, z, stone); }
    public static void Load(float x, float z, int radius) { World.LoadNow(new Vector3(x, 0, z), radius); }

    // --- the player ---
    public static float[] Player() { Vector3 p = Game.player.transform.position; return new float[] { p.x, p.y, p.z }; }
    public static void MoveTo(float x, float y, float z) { Game.player.Teleport(new Vector3(x, y, z)); }
    public static void Look(float yaw, float pitch) { Game.player.Look(yaw, pitch); }
    public static void LookAt(float x, float y, float z) { Vector3 d = new Vector3(x, y, z) - Camera.main.transform.position; Game.player.Look(Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg, -Mathf.Asin(d.normalized.y) * Mathf.Rad2Deg); }
    public static int Health() => Game.health.health;
    public static void SetHealth(int health) { Game.health.health = health; }
    public static void HurtPlayer(int damage) { Game.health.Hurt(damage, Vector3.zero, "a test"); }
    public static void Fly(bool on) { Game.player.flying = on; }

    // --- time and creatures ---
    public static void SetTime(float time) { Game.sky.time = time; }
    public static float TimeOfDay() => Game.sky.time;
    public static int Day() => Game.sky.day;
    public static void SetDay(int day) { Game.sky.day = day; }
    public static bool Night() => Game.sky.IsNight;
    public static void Spawning(bool on) { Game.spawner.enabled = on; }
    public static void Spawn(string kind, float x, float y, float z) { Game.spawner.Create(kind, new Vector3(x, y, z)); }
    public static void Dragon() { Game.spawner.CreateDragon(); }
    public static int Creatures() => Creature.All.Count;
    /// Those that stand under the open sky.
    public static int CreaturesOutside() { int n = 0; foreach (Creature c in Creature.All) if (World.GetSkyLight(Vector3Int.FloorToInt(c.Middle)) >= 13) n++; return n; }
    public static float[] Creature0() { if (Creature.All.Count == 0) return new float[0]; Creature c = Creature.All[0]; Vector3 p = c.Middle; return new float[] { p.x, p.y, p.z, c.health }; }
    public static void HurtCreature(int damage) { Creature.All[0].Hurt(damage, Vector3.zero); }
    /// Says how many there were.
    public static int KillAll() { Creature[] all = Creature.All.ToArray(); foreach (Creature c in all) c.Hurt(100000, Vector3.zero); return all.Length; }
    public static int Pickups() => Object.FindObjectsOfType<Pickup>().Length;
    public static void Explode(float x, float y, float z, float radius) { Explosion.At(new Vector3(x, y, z), radius, 10); }
    public static string Goal() => Goals.Instance.Text;
}
