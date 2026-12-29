package io.github.newmangarry323sketch.rustdeathsound.test;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import net.minecraft.client.resources.sounds.SoundInstance;
import net.minecraft.client.sounds.SoundEventListener;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;

import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;

/**
 * Starts the real client and listens to what its sound engine plays. Needs a working sound device;
 * ALSOFT_DRIVERS=null gives OpenAL a silent one on machines without.
 */
@SuppressWarnings("UnstableApiUsage")
public class DeathSoundClientGameTest implements FabricClientGameTest {
	private static final String DEATH_EVENT = "minecraft:entity.player.death";
	private static final String HEADSHOT = "rustdeathsound:headshot";

	@Override
	public void runTest(ClientGameTestContext context) {
		try (TestSingleplayerContext singleplayer = context.worldBuilder().create()) {
			singleplayer.getConnection().waitForChunksRender();

			// The sound file of every player death heard, in order.
			List<String> heard = new CopyOnWriteArrayList<>();
			SoundEventListener listener = (instance, events, range) -> {
				if (id(instance).equals(DEATH_EVENT)) {
					heard.add(instance.getSound().getLocation().toString());
				}
			};
			context.runOnClient(client -> client.getSoundManager().addListener(listener));

			// Another player's death reaches this client as a sound sent by the server. Repeated, because
			// the game picks at random if any vanilla variants were left in the list.
			for (int i = 1; i <= 20; i++) {
				int expected = i;
				singleplayer.getServer().runOnServer(server -> {
					ServerPlayer player = server.getPlayerList().getPlayers().getFirst();
					server.overworld().playSound(null, player.getX() + 3, player.getY(), player.getZ(),
							SoundEvents.PLAYER_DEATH, SoundSource.PLAYERS, 1.0F, 1.0F);
				});
				context.waitFor(client -> heard.size() >= expected);
			}

			// Our own death, for real.
			heard.add("own death");
			singleplayer.getServer().runCommand("/kill @a");
			context.waitFor(client -> heard.size() >= 22);
			context.waitTicks(20);
			context.runOnClient(client -> client.getSoundManager().removeListener(listener));

			List<String> others = heard.subList(0, 20);
			List<String> own = heard.subList(21, heard.size());

			if (!others.stream().allMatch(HEADSHOT::equals) || !own.equals(List.of(HEADSHOT))) {
				throw new AssertionError("Wrong death sounds. Others: " + others + ", own: " + own);
			}

			System.out.println("[rustdeathsound-test] passed. Others: " + others.size() + "x " + HEADSHOT + ", own: " + own);
			context.runOnClient(client -> client.player.respawn());
			context.waitTicks(20);
		}
	}

	private static String id(SoundInstance instance) {
		return instance.getIdentifier().toString();
	}
}
