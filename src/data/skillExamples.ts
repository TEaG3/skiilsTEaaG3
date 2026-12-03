export const SKILL_FEW_SHOT_EXAMPLES: Record<string, string> = {
  'skill-01-master': `BAD: "Certainly! Here is your full 200-line script rewritten..."
GOOD:
Diagnosis: Uncached GetComponent in Update() causes per-frame reflection lookup.
Plan: (1) Cache component in Awake(), (2) Keep existing movement math untouched.
Patch (PlayerMover.cs :: Awake / Update):
- // Remove: GetComponent<Rigidbody>().velocity = ...
+ [SerializeField] private Rigidbody _rb; // cached in Awake()
Verify: Open Profiler -> CPU Usage -> verify 0 B GC Alloc on PlayerMover.Update.`,

  'skill-02-cleancode': `BAD: if (!isDead && !isStunned && isGrounded && !isClimbing) { AudioManager.Instance.PlayJump(); }
GOOD:
enum PlayerState { Locomotion, Jumping, Dashing, Stunned, Dead }
public event Action OnJumped; // Audio & UI subscribe externally; zero cross-references.`,

  'skill-11-task-handoff': `BAD: Pasting 400 lines of chat transcript into Claude/Cursor saying "continue this".
GOOD:
[HANDOFF PACKET -> Skill #16 Render Optimizer | Engine: Unity URP]
1. Goal: Cut enemy flash draw calls from 48 to 1 batched draw.
2. Files: Assets/Scripts/Combat/HitFlash.cs (locked signature: TriggerFlash(float duration))
3. Open Risk: Verify SRP Batcher stays compatible after adding _HitFlashColor float.
4. Verify: Frame Debugger -> SRP Batcher count <= 1 batch for EnemyFlash material.`,

  'skill-12-memory-gc': `BAD: void Update() { var hits = Physics.OverlapSphere(pos, 5f).Where(h => h.CompareTag("Enemy")).ToList(); }
GOOD:
private readonly Collider[] _hitBuffer = new Collider[32]; // allocated once
int count = Physics.OverlapSphereNonAlloc(pos, 5f, _hitBuffer, _enemyMask); // 0 B GC Alloc`,

  'skill-13-async-jobs': `BAD: async void LoadNextArena() { var res = await Addressables.LoadAssetAsync<GameObject>(key).Task; Instantiate(res); }
GOOD:
using var cts = CancellationTokenSource.CreateLinkedTokenSource(destroyCancellationToken);
var prefab = await LoadAssetSafeAsync(key, cts.Token); // exits safely if scene unloads`,

  'skill-14-data-driven': `BAD: weaponData.currentAmmo--; // mutating shared ScriptableObject asset directly!
GOOD:
public sealed class WeaponConfig : ScriptableObject { [Min(1)] public int maxAmmo = 30; }
public struct WeaponRuntimeState { public int currentAmmo; public float cooldownTimer; }`,

  'skill-15-editor-tools': `BAD: Calling Selection.activeTransform.position = Vector3.zero without Undo or Editor guards.
GOOD:
#if UNITY_EDITOR
Undo.RecordObjects(targets, "Snap Props to Ground");
// raycast & mark EditorUtility.SetDirty(t) cleanly inside #if UNITY_EDITOR
#endif`,

  'skill-16-character-feel': `BAD: if (isGrounded && Input.GetButtonDown("Jump")) Jump();
GOOD:
if (_jumpBufferTimer > 0f && _coyoteTimer > 0f) { ExecuteJump(); _jumpBufferTimer = 0f; _coyoteTimer = 0f; }`,

  'skill-17-combat-hitbox': `BAD: void OnTriggerEnter(Collider other) { if (isAttacking) other.GetComponent<Enemy>().hp -= 10; }
GOOD:
private readonly HashSet<int> _hitTargetsThisSwing = new(); // cleared on AttackStart()
if (_hitTargetsThisSwing.Add(id) && other.TryGetComponent(out IDamageable dmg)) dmg.ApplyDamage(ctx);`,

  'skill-18-camera-rig': `BAD: void Update() { transform.position = Vector3.Lerp(transform.position, target.position, Time.deltaTime * 6f); }
GOOD:
void LateUpdate() { float t = 1f - Mathf.Exp(-followSharpness * Time.deltaTime); transform.position = Vector3.Lerp(transform.position, _desiredPos, t); }`,

  'skill-19-inventory-loot': `BAD: uiSlotText.text = item.name; slots.Add(item); // UI and state mixed, partial craft loses gold
GOOD:
if (!CanCraft(recipe) || !HasSpace(recipe.result)) return false; // atomic pre-check
ConsumeIngredients(recipe); AddItem(recipe.result); OnSlotChanged?.Invoke(changedSlot);`,

  'skill-20-quests-dialogue': `BAD: void Update() { if (player.kills >= 10) CompleteQuest("q_bandits"); }
GOOD:
void OnEnable() => CombatEvents.OnEnemyKilled += HandleEnemyKilled; // reactive event only
DialogueNode: { speakerId: "npc_smith", lineKey: "DLG_SMITH_INTRO_01" }`,

  'skill-21-pcg-levels': `BAD: Random.Range(0, rooms.Count) directly inside main loop with no path verification.
GOOD:
var rng = new System.Random(levelSeed);
GenerateRooms(rng); if (!HasPathBFS(startRoom, bossRoom)) ConnectNearestCorridor();`,

  'skill-22-audio-pooling': `BAD: AudioSource.PlayClipAtPoint(shootClip, muzzle.position); // spawns temporary GameObject per shot
GOOD:
if (Time.time - _lastCueTime < 0.04f) return; // voice cooldown
_audioPool.PlaySpatial(shootClip, muzzle.position, pitch: Random.Range(0.95f, 1.05f));`,

  'skill-08-physics-net': `BAD: void Update() { rb.AddForce(Vector3.up * jumpForce); }
GOOD: Capture jumpPressed in Update() -> apply rb.AddForce() exclusively inside FixedUpdate().`,

  'skill-03-render': `BAD: renderer.material.color = tint; // clones material, breaks SRP/Dynamic Batching
GOOD:
private static readonly int ColorId = Shader.PropertyToID("_BaseColor");
_propBlock.SetColor(ColorId, tint);
_renderer.SetPropertyBlock(_propBlock); // Preserves batching & GPU Instancing`,

  'skill-23-shader-opt': `BAD: if (dist < _Radius) { col = _HotColor; } else { col = _ColdColor; }
GOOD:
float distSq = dot(delta, delta);
float mask = 1.0 - step(_Radius * _Radius, distSq);
half3 col = lerp(_ColdColor, _HotColor, mask); // branchless SRP-compatible HLSL`,

  'skill-24-compute-gpu': `BAD: computeBuffer.GetData(_cpuMatrices); // forces GPU pipeline flush every frame!
GOOD:
_cullCompute.Dispatch(kernel, groupsX, 1, 1);
ComputeBuffer.CopyCount(_visibleBuffer, _argsBuffer, 4);
Graphics.DrawMeshInstancedIndirect(_mesh, 0, _mat, _bounds, _argsBuffer);`,

  'skill-25-lighting-postfx': `BAD: 8 real-time Shadow-Casting Point Lights + 250m shadow distance on mobile.
GOOD: Bake static lightmaps + Light Probes; 1 real-time Directional light (Shadow Distance 40m, 2 Cascades).`,

  'skill-26-vfx-overdraw': `BAD: 30 huge alpha-blended smoke quads overlapping 80% empty transparent texture space.
GOOD: Tight-cut 8-vertex particle mesh + 4x4 Flipbook Atlas + pooled emitter capped at max 24 active particles.`,

  'skill-27-water-foliage': `BAD: void Update() { foreach (var grass in grassObjs) grass.Rotate(...); }
GOOD: GPU Instanced grass mesh with wind sway calculated purely inside Vertex Shader + CastShadows = Off.`,

  'skill-28-threejs-webgl': `BAD: function animate() { const dir = new THREE.Vector3().subVectors(a, b); ... }
GOOD:
const _tmpDir = new THREE.Vector3(); // module-level scratch
// inside animate(): _tmpDir.subVectors(a, b); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));`,

  'skill-04-3d-blender': `BAD: "Select each of the 60 objects, press Ctrl+A -> Apply Scale, then export manually."
GOOD:
for obj in [o for o in bpy.data.collections["Props"].objects if o.type == "MESH"]:
    # Apply transforms, shift origin to min-Z bounding box base, export glTF (+Y up)`,

  'skill-29-blender-lod-bake': `BAD: Loading separate 4K AO, Roughness, and Metallic maps marked sRGB.
GOOD: Pack AO(R) + Roughness(G) + Metallic(B) into T_Asset_ORM (Linear/Non-Color) + generate LOD0-3 via Decimate script.`,

  'skill-05-animation': `BAD: Jump transition HasExitTime = true (0.35s delay before player leaves ground)
GOOD:
Jump transition: HasExitTime = false, TransitionDuration = 0.06s; UpperBody AvatarMask for Aim/Reload.`,

  'skill-30-ik-ragdoll': `BAD: Applying Foot IK offset without lowering character pelvis (knee pops or floats).
GOOD: Move pelvis down by min(leftFootDelta, rightFootDelta) inside OnAnimatorIK with ground LayerMask only.`,

  'skill-31-sequencer-tween': `BAD: transform.DOMoveY(2f, 0.5f); // stays alive if pooled enemy respawns!
GOOD:
private Tween _moveTween;
void OnDisable() => _moveTween?.Kill(); // deterministic cleanup before returning to Pool`,

  'skill-09-npc-ai': `BAD: void Update() { agent.SetDestination(player.position); Physics.Raycast(...); }
GOOD: Stagger AI tick every 0.2s; check (playerPos - pos).sqrMagnitude <= rangeSq before firing Raycast.`,

  'skill-32-boss-director': `BAD: 12 enemies surround player and swing simultaneously with 0s telegraph.
GOOD:
if (_tokenCoordinator.TryClaimToken(this, maxConcurrent: 2)) StartCoroutine(TelegraphThenStrike(0.6s));`,

  'skill-33-multiplayer-netcode': `BAD: [ServerRpc] void DealDamageServerRpc(ulong targetId, int dmg) => ApplyDamage(targetId, dmg);
GOOD: Client sends aim/input TickInput only -> Server runs authoritative raycast & range validation before applying damage.`,

  'skill-34-save-migration': `BAD: File.WriteAllText(savePath, JsonUtility.ToJson(playerController));
GOOD:
WriteTempThenAtomicReplace(savePath, MigrateToLatest(new SaveDTO { schemaVersion = 3, checksum = crc }));`,

  'skill-06-debug': `BAD: try { enemy.Die(); } catch (NullReferenceException) { /* ignore */ }
GOOD:
Root Cause: OnEnemyDied delegate remains subscribed after scene reload (destroyed listener).
Fix: Unsubscribe in OnDisable() -= HandleEnemyDied.
Search Pattern: grep -rn "+= OnEnemyDied" Assets/Scripts`,

  'skill-10-ui-rtl': `BAD: void Update() { scoreText.text = "Score: " + score; } inside main static HUD Canvas.
GOOD: Move dynamic HUD counters to DynamicHUDCanvas; update only inside OnScoreChanged event handler.`,

  'skill-35-automated-qa': `BAD: "Looks good in scene view" with zero automated tests.
GOOD:
[Test] public void InventoryCraft_AtomicFailure_KeepsIngredients() { ... Assert.AreEqual(5, inv.Count("iron")); }`,

  'skill-07-production': `BAD: Assets/cube_final_v3_NEW.fbx inside root Assets/ with 4K uncompressed textures.
GOOD: Assets/Props/Crate/SM_Crate_01.fbx + T_Crate_ORM.png (ASTC 6x6 / BC7 compressed).`,
};
