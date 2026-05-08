import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Animated,
  TouchableOpacity,
  StatusBar,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Check, ArrowRight } from "lucide-react-native";
import { Fonts } from "../../src/constants/fonts";
import { useTranslation } from "react-i18next";

const { width: W, height: H } = Dimensions.get("window");

export default function WelcomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  // Entrance animations
  const wordmarkOp    = useRef(new Animated.Value(0)).current;
  const wordmarkY     = useRef(new Animated.Value(24)).current;
  const cardsOp       = useRef(new Animated.Value(0)).current;
  const cardsY        = useRef(new Animated.Value(30)).current;
  const ctaOp         = useRef(new Animated.Value(0)).current;
  const ctaY          = useRef(new Animated.Value(24)).current;

  // Subtle floating animation for cards
  const floatAnim1 = useRef(new Animated.Value(0)).current;
  const floatAnim2 = useRef(new Animated.Value(0)).current;
  const floatAnim3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Floating loops
    const makeFloat = (anim: Animated.Value, duration: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, { toValue: 1, duration, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration, useNativeDriver: true }),
        ])
      );
    makeFloat(floatAnim1, 2800).start();
    makeFloat(floatAnim2, 3400).start();
    makeFloat(floatAnim3, 2200).start();

    // Staggered entrance
    Animated.stagger(120, [
      Animated.parallel([
        Animated.timing(wordmarkOp, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.spring(wordmarkY, { toValue: 0, tension: 70, friction: 12, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(cardsOp, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.spring(cardsY, { toValue: 0, tension: 60, friction: 12, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(ctaOp, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.spring(ctaY, { toValue: 0, tension: 80, friction: 12, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  const float1Y = floatAnim1.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });
  const float2Y = floatAnim2.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const float3Y = floatAnim3.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0E1020" />

      {/* Layered radial gradient orbs */}
      <View style={[styles.orb, { left: -100, top: -80, width: 320, height: 320 }]}>
        <LinearGradient
          colors={["rgba(123,44,255,0.60)", "transparent"]}
          style={{ flex: 1, borderRadius: 160 }}
        />
      </View>
      <View style={[styles.orb, { right: -80, top: 60, width: 280, height: 280 }]}>
        <LinearGradient
          colors={["rgba(30,168,255,0.50)", "transparent"]}
          style={{ flex: 1, borderRadius: 140 }}
        />
      </View>
      <View style={[styles.orb, { left: -50, bottom: -100, width: 340, height: 340 }]}>
        <LinearGradient
          colors={["rgba(34,214,154,0.45)", "transparent"]}
          style={{ flex: 1, borderRadius: 170 }}
        />
      </View>
      {/* Centre vignette */}
      <LinearGradient
        colors={["transparent", "rgba(14,16,32,0.55)"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />

      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>

        {/* Hero wordmark */}
        <Animated.View
          style={[
            styles.wordmarkArea,
            { opacity: wordmarkOp, transform: [{ translateY: wordmarkY }] },
          ]}
        >
          <Text style={styles.welcomeLabel}>welcome to</Text>
          <LinearGradient
            colors={["#7B2CFF", "#4F4DFF", "#1EA8FF", "#22D69A"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.wordmarkGradient}
          >
            <Text style={styles.wordmark}>hobio</Text>
          </LinearGradient>
          <Text style={styles.tagline}>one app. every hobby.</Text>
        </Animated.View>

        {/* Floating preview cards */}
        <Animated.View
          style={[
            styles.cardsArea,
            { opacity: cardsOp, transform: [{ translateY: cardsY }] },
          ]}
        >
          {/* Card 1 — session preview */}
          <Animated.View
            style={[
              styles.previewCard,
              styles.card1,
              { transform: [{ rotate: "-6deg" }, { translateY: float1Y }] },
            ]}
          >
            <View style={styles.cardRow}>
              <LinearGradient
                colors={["#22D69A", "#1EA8FF"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.cardIcon}
              >
                <Text style={{ fontSize: 14 }}>⚽</Text>
              </LinearGradient>
              <View>
                <Text style={styles.cardMeta}>Today · 15:30</Text>
                <Text style={styles.cardTitle}>U10 Football</Text>
              </View>
            </View>
            <View style={[styles.cardRow, { marginTop: 10 }]}>
              {["A", "S", "N"].map((init, i) => (
                <LinearGradient
                  key={init}
                  colors={i === 0 ? ["#7B2CFF", "#1EA8FF"] : i === 1 ? ["#FF6B8A", "#FFB547"] : ["#22D69A", "#1EA8FF"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.miniAvatar, { marginLeft: i ? -6 : 0 }]}
                >
                  <Text style={styles.miniAvatarText}>{init}</Text>
                </LinearGradient>
              ))}
              <Text style={styles.cardMeta}>  +15</Text>
            </View>
          </Animated.View>

          {/* Card 2 — gradient stats */}
          <Animated.View
            style={[
              styles.previewCard,
              styles.card2,
              { transform: [{ rotate: "5deg" }, { translateY: float2Y }] },
            ]}
          >
            <LinearGradient
              colors={["#7B2CFF", "#4F4DFF", "#1EA8FF", "#22D69A"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.card2Gradient}
            >
              <Text style={styles.card2Label}>WEEK</Text>
              <Text style={styles.card2Big}>12</Text>
              <Text style={styles.card2Sub}>sessions</Text>
              <View style={styles.card2Bar}>
                <View style={[styles.card2BarFill, { width: "65%" }]} />
              </View>
              <Text style={styles.card2Stat}>94% attended</Text>
            </LinearGradient>
          </Animated.View>

          {/* Card 3 — notification */}
          <Animated.View
            style={[
              styles.previewCard,
              styles.card3,
              { transform: [{ rotate: "-3deg" }, { translateY: float3Y }] },
            ]}
          >
            <LinearGradient
              colors={["#FF6B8A", "#FFB547"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.notifIcon}
            >
              <Check size={16} color="white" strokeWidth={3} />
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Text style={styles.notifTitle}>Mia is at ballet</Text>
              <Text style={styles.notifSub}>Marked present · 17:00</Text>
            </View>
          </Animated.View>
        </Animated.View>

        {/* CTA buttons */}
        <Animated.View
          style={[
            styles.ctaArea,
            { opacity: ctaOp, transform: [{ translateY: ctaY }] },
          ]}
        >
          {/* Primary: Get started */}
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => router.push("/(auth)/sign-up")}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>{t("auth.getStarted")}</Text>
            <ArrowRight size={18} color="#0E1020" strokeWidth={2.4} />
          </TouchableOpacity>

          {/* Secondary: Invite code */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push("/join/enter")}
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryBtnText}>{t("auth.iHaveInviteCode") ?? "I have an invite code"}</Text>
          </TouchableOpacity>

          {/* Sign in link */}
          <TouchableOpacity
            onPress={() => router.push("/(auth)/sign-in")}
            activeOpacity={0.7}
          >
            <Text style={styles.signinRow}>
              {t("auth.alreadyHaveAccountShort") ?? "Already a hobio?"}{" "}
              <Text style={styles.signinLink}>{t("auth.signIn") ?? "Sign in"}</Text>
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0E1020",
  },
  safe: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 24,
  },
  orb: {
    position: "absolute",
  },

  // Wordmark
  wordmarkArea: {
    alignItems: "center",
    marginTop: 16,
  },
  welcomeLabel: {
    fontSize: 12,
    fontFamily: Fonts.semiBold,
    letterSpacing: 1.8,
    color: "rgba(255,255,255,0.65)",
    textTransform: "uppercase",
    marginBottom: 8,
  },
  wordmarkGradient: {
    borderRadius: 8,
    paddingHorizontal: 4,
  },
  wordmark: {
    fontSize: 96,
    fontFamily: Fonts.extraBold,
    letterSpacing: -5,
    color: "white",
    lineHeight: 100,
  },
  tagline: {
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: "rgba(255,255,255,0.65)",
    letterSpacing: 0.4,
    marginTop: 6,
  },

  // Cards collage
  cardsArea: {
    height: 300,
    position: "relative",
  },
  previewCard: {
    position: "absolute",
    borderRadius: 18,
    overflow: "hidden",
  },
  card1: {
    left: 12,
    top: 10,
    width: 192,
    padding: 14,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.18)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.40,
    shadowRadius: 24,
    elevation: 10,
  },
  card2: {
    right: 16,
    top: 40,
    width: 162,
    shadowColor: "#7B2CFF",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.60,
    shadowRadius: 28,
    elevation: 12,
  },
  card2Gradient: {
    padding: 16,
    borderRadius: 18,
  },
  card3: {
    left: 50,
    top: 200,
    width: 210,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    backgroundColor: "rgba(255,255,255,0.95)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 8,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cardIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  cardMeta: {
    fontSize: 9,
    fontFamily: Fonts.medium,
    color: "rgba(255,255,255,0.65)",
  },
  cardTitle: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: "white",
  },
  miniAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.12)",
  },
  miniAvatarText: {
    fontSize: 8,
    fontFamily: Fonts.bold,
    color: "white",
  },
  card2Label: {
    fontSize: 9,
    fontFamily: Fonts.bold,
    letterSpacing: 0.8,
    color: "rgba(255,255,255,0.85)",
  },
  card2Big: {
    fontSize: 38,
    fontFamily: Fonts.extraBold,
    letterSpacing: -1,
    color: "white",
    lineHeight: 44,
    marginTop: 4,
  },
  card2Sub: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: "rgba(255,255,255,0.75)",
    marginTop: -6,
    marginBottom: 10,
  },
  card2Bar: {
    height: 4,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.25)",
    overflow: "hidden",
    marginBottom: 6,
  },
  card2BarFill: {
    height: "100%",
    backgroundColor: "white",
    borderRadius: 99,
  },
  card2Stat: {
    fontSize: 10,
    fontFamily: Fonts.medium,
    color: "rgba(255,255,255,0.85)",
  },
  notifIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  notifTitle: {
    fontSize: 11,
    fontFamily: Fonts.bold,
    color: "#0E1020",
  },
  notifSub: {
    fontSize: 9.5,
    fontFamily: Fonts.medium,
    color: "#6B6E84",
    marginTop: 2,
  },

  // CTAs
  ctaArea: {
    gap: 10,
  },
  primaryBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: "white",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: "#0E1020",
    letterSpacing: -0.2,
  },
  secondaryBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.20)",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: "white",
  },
  signinRow: {
    textAlign: "center",
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: "rgba(255,255,255,0.50)",
    marginTop: 4,
  },
  signinLink: {
    color: "white",
    fontFamily: Fonts.semiBold,
  },
});
