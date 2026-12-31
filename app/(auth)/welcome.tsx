import React, { useMemo, useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  Dimensions,
  Animated,
  TouchableOpacity,
} from "react-native";
import { useLanguageStore } from "../../src/stores/languageStore";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Sparkles, Zap, Heart } from "lucide-react-native";
import { Button, AnimatedBackground } from "../../src/components/ui";
import type { ThemeColors } from "../../src/constants/colors";
import { Fonts } from "../../src/constants/fonts";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../src/hooks/useTheme";

const { width: W } = Dimensions.get("window");

const SPORT_EMOJIS = ["⚽", "🎨", "🎵", "🏀", "💃", "🎾"];
const ORBIT_RADIUS = 88;

// ── Orbiting emoji rendered with RN Animated ──
function OrbitingEmoji({
  emoji, index, total, orbitAnim,
}: {
  emoji: string; index: number; total: number; orbitAnim: Animated.Value;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const baseAngle = (index / total) * Math.PI * 2;
  const x = orbitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [
      Math.cos(baseAngle) * ORBIT_RADIUS - 16,
      Math.cos(baseAngle + Math.PI * 2) * ORBIT_RADIUS - 16,
    ],
  });
  const y = orbitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [
      Math.sin(baseAngle) * ORBIT_RADIUS - 16,
      Math.sin(baseAngle + Math.PI * 2) * ORBIT_RADIUS - 16,
    ],
  });

  return (
    <Animated.Text
      style={[styles.orbitEmoji, { transform: [{ translateX: x }, { translateY: y }] }]}
    >
      {emoji}
    </Animated.Text>
  );
}

export default function WelcomeScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { t, i18n } = useTranslation();
  const setLanguage = useLanguageStore((s) => s.setMode);
  const router = useRouter();

  const PILLS = [
    { icon: Sparkles, text: t("auth.welcomePillConnect"), color: colors.strong.primary },
    { icon: Zap, text: t("auth.welcomePillGrow"), color: colors.strong.secondary },
    { icon: Heart, text: t("auth.welcomePillThrive"), color: colors.strong.accent },
  ];

  // Orbit rotation (0→1 over 10 s, looping)
  const orbitAnim = useRef(new Animated.Value(0)).current;

  // Entrance animations
  const logoScale    = useRef(new Animated.Value(0)).current;
  const logoOpacity  = useRef(new Animated.Value(0)).current;
  const pillsY       = useRef(new Animated.Value(20)).current;
  const pillsOpacity = useRef(new Animated.Value(0)).current;
  const taglineOp    = useRef(new Animated.Value(0)).current;
  const illustOp     = useRef(new Animated.Value(0)).current;
  const illustScale  = useRef(new Animated.Value(0.8)).current;
  const btnsY        = useRef(new Animated.Value(20)).current;
  const btnsOpacity  = useRef(new Animated.Value(0)).current;

  // Pulsing centre circle
  const pulseScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Orbit loop
    Animated.loop(
      Animated.timing(orbitAnim, { toValue: 1, duration: 10000, useNativeDriver: true }),
    ).start();

    // Pulsing centre
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseScale, { toValue: 1.2, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseScale, { toValue: 1,   duration: 900, useNativeDriver: true }),
      ]),
    ).start();

    // Staggered entrance
    Animated.sequence([
      Animated.parallel([
        Animated.spring(logoScale,  { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
        Animated.timing(logoOpacity, { toValue: 1, duration: 350, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.spring(pillsY,    { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }),
        Animated.timing(pillsOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]),
      Animated.timing(taglineOp, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.parallel([
        Animated.spring(illustScale,  { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
        Animated.timing(illustOp,     { toValue: 1, duration: 400, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.spring(btnsY,     { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }),
        Animated.timing(btnsOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      {/* Floating colour blobs */}
      <AnimatedBackground />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          onPress={() => setLanguage(i18n.language === "lt" ? "en" : "lt")}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={i18n.language === "lt" ? "Switch to English" : "Perjungti į lietuvių kalbą"}
          style={styles.languageButton}
        >
          <Text style={styles.languageText}>{i18n.language === "lt" ? "English" : "Lietuvių"}</Text>
        </TouchableOpacity>

        {/* ── Brand Logo ── */}
        <Animated.View
          style={[
            styles.logoArea,
            { transform: [{ scale: logoScale }], opacity: logoOpacity },
          ]}
        >
          <Image
            source={require("../../assets/hobio-brand-logo.png")}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </Animated.View>

        {/* ── Feature pills ── */}
        <Animated.View
          style={[
            styles.pillsRow,
            { transform: [{ translateY: pillsY }], opacity: pillsOpacity },
          ]}
        >
          {PILLS.map(({ icon: Icon, text, color }) => (
            <View key={text} style={[styles.pill, { borderColor: color }]}>
              <Icon size={14} color={color} strokeWidth={2.5} />
              <Text style={[styles.pillText, { color }]}>{text}</Text>
            </View>
          ))}
        </Animated.View>

        {/* ── Tagline ── */}
        <Animated.Text style={[styles.tagline, { opacity: taglineOp }]}>
          {t("auth.welcomeTagline")}{"\n"}
          <Text style={styles.taglineAccent}>{t("auth.welcomeTaglineAccent")}</Text>
        </Animated.Text>

        {/* ── Illustration: orbiting emojis ── */}
        <Animated.View
          style={[
            styles.orbitContainer,
            { transform: [{ scale: illustScale }], opacity: illustOp },
          ]}
        >
          {/* Pulsing centre */}
          <Animated.View
            style={[
              styles.orbitCenter,
              { transform: [{ scale: pulseScale }] },
            ]}
          />

          {/* Orbiting emojis */}
          {SPORT_EMOJIS.map((emoji, i) => (
            <OrbitingEmoji
              key={i}
              emoji={emoji}
              index={i}
              total={SPORT_EMOJIS.length}
              orbitAnim={orbitAnim}
            />
          ))}
        </Animated.View>

        {/* ── CTA Buttons ── */}
        <Animated.View
          style={[
            styles.buttons,
            { transform: [{ translateY: btnsY }], opacity: btnsOpacity },
          ]}
        >
          <Button
            title={t("auth.getStarted")}
            size="lg"
            onPress={() => router.push("/(auth)/sign-up")}
          />
          <Button
            title={t("auth.alreadyHaveAccount")}
            size="lg"
            variant="ghost"
            onPress={() => router.push("/(auth)/sign-in")}
          />
        </Animated.View>

        {/* ── Footer ── */}
        <Animated.Text style={[styles.footer, { opacity: btnsOpacity }]}>
          {t("auth.welcomeFooter")}
        </Animated.Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: ThemeColors) => (StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 32,
    gap: 24,
  },
  languageButton: {
    alignSelf: "flex-end",
    minHeight: 44,
    justifyContent: "center",
  },
  languageText: {
    fontSize: 15,
    fontFamily: Fonts.semiBold,
    color: colors.text.primary,
  },
  logoArea: {
    alignItems: "center",
  },
  logoImage: {
    width: 200,
    height: 80,
  },
  pillsRow: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
    justifyContent: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    backgroundColor: colors.surface,
  },
  pillText: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
  },
  tagline: {
    fontSize: 17,
    fontFamily: Fonts.medium,
    color: colors.text.secondary,
    textAlign: "center",
    lineHeight: 26,
  },
  taglineAccent: {
    color: colors.strong.primary,
    fontFamily: Fonts.bold,
  },
  orbitContainer: {
    width: ORBIT_RADIUS * 2 + 80,
    height: ORBIT_RADIUS * 2 + 80,
    alignItems: "center",
    justifyContent: "center",
  },
  orbitCenter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.strong.primary,
    opacity: 0.65,
  },
  orbitEmoji: {
    position: "absolute",
    fontSize: 32,
    lineHeight: 40,
  },
  buttons: {
    width: "100%",
    gap: 12,
  },
  footer: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: colors.text.secondary,
    textAlign: "center",
  },
}));
