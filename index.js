import "dotenv/config";
import express from "express";
import { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder } from "discord.js";

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

if (!TOKEN || !CLIENT_ID) {
  throw new Error("❌ ต้องตั้งค่า DISCORD_TOKEN และ CLIENT_ID ใน .env ก่อน");
}

const app = express();
app.get("/", (req, res) => res.send("✅ Bot is running"));
const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => console.log(`🌐 Web server running on port ${PORT}`));

// ---------------- Discord Bot ----------------
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const breakTimes = new Map();

const commands = [
  new SlashCommandBuilder().setName("break-in").setDescription("เริ่มจับเวลาเบรก (1 ชั่วโมง)"),
  new SlashCommandBuilder().setName("break-out").setDescription("หยุดจับเวลาเบรก"),
  new SlashCommandBuilder().setName("status").setDescription("เช็กสถานะการเบรก")
].map((command) => command.toJSON());

const rest = new REST({ version: "10" }).setToken(TOKEN);
(async () => {
  try {
    console.log("⏳ กำลังรีจิสเตอร์ Slash Commands...");
    await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
    console.log("✅ รีจิสเตอร์ Slash Commands สำเร็จ");
  } catch (error) {
    console.error(error);
  }
})();

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const { commandName, user } = interaction;

  try {
    await interaction.deferReply();

    if (commandName === "break-in") {
      if (breakTimes.has(user.id)) {
        clearTimeout(breakTimes.get(user.id).timer1);
        clearTimeout(breakTimes.get(user.id).timer2);
      }
      const startTime = Date.now();

      const timer1 = setTimeout(() => {
        const channel = interaction.channel;
        if (channel) channel.send(`⏰ <@${user.id}> เหลือเวลาเบรกอีก 10 นาที จะครบ 1 ชั่วโมงแล้ว!`);
      }, 50 * 60 * 1000);

      const timer2 = setTimeout(() => {
        const channel = interaction.channel;
        if (channel) channel.send(`✅ <@${user.id}> ครบเวลาเบรก 1 ชั่วโมงแล้ว!`);
      }, 60 * 60 * 1000);

      breakTimes.set(user.id, { startTime, timer1, timer2 });
      await interaction.editReply(`⏱️ ${user.username} เริ่มเบรกแล้ว! จะครบเวลาในอีก 1 ชั่วโมง`);
    }

    if (commandName === "break-out") {
      if (!breakTimes.has(user.id)) {
        await interaction.editReply(`⚠️ ${user.username} คุณยังไม่ได้เริ่มเบรก`);
        return;
      }
      const { startTime, timer1, timer2 } = breakTimes.get(user.id);
      breakTimes.delete(user.id);
      clearTimeout(timer1);
      clearTimeout(timer2);

      const elapsed = Date.now() - startTime;
      const minutes = Math.floor(elapsed / 60000);

      if (elapsed > 60 * 60 * 1000) {
        await interaction.editReply(`⏰ ${user.username} เบรก ${minutes} นาที (เกินเวลา!)`);
      } else {
        await interaction.editReply(`✅ ${user.username} เบรก ${minutes} นาที (ภายในเวลา)`);
      }
    }

    if (commandName === "status") {
      if (breakTimes.size === 0) {
        await interaction.editReply("ℹ️ ตอนนี้ยังไม่มีใครกำลังเบรกอยู่");
        return;
      }

      let statusMsg = "📋 สถานะการเบรก:\n";
      for (const [uid, { startTime }] of breakTimes) {
        const elapsed = Date.now() - startTime;
        const remaining = Math.max(60 - Math.floor(elapsed / 60000), 0);
        statusMsg += `- <@${uid}> เหลืออีก **${remaining} นาที**\n`;
      }
      await interaction.editReply(statusMsg);
    }

  } catch (err) {
    console.error("❌ Interaction error:", err);
    try {
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: "⚠️ มีข้อผิดพลาดเกิดขึ้น", ephemeral: true });
      } else {
        await interaction.followUp({ content: "⚠️ มีข้อผิดพลาดเกิดขึ้น", ephemeral: true });
      }
    } catch (e) {
      console.error("❌ Failed to send error reply:", e);
    }
  }
});

client.once("ready", () => console.log(`🤖 Logged in as ${client.user.tag}`));
client.login(TOKEN);
