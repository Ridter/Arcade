import { useCallback, useState } from "react";
import { fetchAuthChallenge } from "../../shared/arcade-sdk.js";
import { isValidPin, PIN_ERROR } from "../../shared/api-utils.js";

function normalizePin(value: string) {
  return value.replace(/[^A-Za-z0-9]/g, "").slice(0, 6);
}

export type AuthMode = "login" | "register";

export type AuthSubmitParams = {
  action: AuthMode;
  nickname: string;
  pin: string;
  challengeId: string;
  captcha: string;
};

export function useAuthForm() {
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [nickname, setNickname] = useState("");
  const [pin, setPin] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [question, setQuestion] = useState("正在出题...");
  const [authMsg, setAuthMsg] = useState("");
  const [authOk, setAuthOk] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const setPrompt = useCallback((msg: string, ok = false) => {
    setAuthOk(ok);
    setAuthMsg(msg);
  }, []);

  const switchMode = useCallback((mode: AuthMode) => {
    setAuthMode(mode);
    setAuthMsg("");
  }, []);

  const loadCaptcha = useCallback(async () => {
    setChallengeId("");
    setQuestion("正在出题...");
    setCaptcha("");
    try {
      const data = await fetchAuthChallenge();
      setChallengeId(data.challengeId);
      setQuestion(data.question);
    } catch (err: any) {
      setQuestion("出题失败，点换一题");
      setAuthOk(false);
      setAuthMsg(err?.message || "验证题加载失败");
    }
  }, []);

  const runSubmit = useCallback(
    async <T>(
      executor: (params: AuthSubmitParams) => Promise<T>,
      onSuccessMsg?: (mode: AuthMode) => string
    ): Promise<T | null> => {
      const name = nickname.trim();
      const pinValue = pin.trim();
      const captchaValue = captcha.trim();
      if (!name) {
        setPrompt("先写昵称", false);
        return null;
      }
      if (!isValidPin(pinValue, { allowLegacy: authMode === "login" })) {
        setPrompt(PIN_ERROR, false);
        return null;
      }
      if (!/^\d{1,2}$/.test(captchaValue)) {
        setPrompt("先算出验证题", false);
        return null;
      }

      setAuthBusy(true);
      setPrompt("请稍等...", true);
      try {
        const res = await executor({
          action: authMode,
          nickname: name,
          pin: pinValue,
          challengeId,
          captcha: captchaValue
        });
        setPin("");
        setCaptcha("");
        const msg = onSuccessMsg ? onSuccessMsg(authMode) : authMode === "register" ? "注册好了" : "";
        setPrompt(msg, !!msg);
        return res;
      } catch (err: any) {
        setPrompt(err?.message || "登录失败", false);
        if (err?.refreshChallenge !== false) loadCaptcha();
        return null;
      } finally {
        setAuthBusy(false);
      }
    },
    [authMode, nickname, pin, captcha, challengeId, loadCaptcha, setPrompt]
  );

  return {
    authMode,
    switchMode,
    nickname,
    setNickname,
    pin,
    setPin: (value: string) => setPin(normalizePin(value)),
    captcha,
    setCaptcha,
    question,
    authMsg,
    authOk,
    authBusy,
    setPrompt,
    loadCaptcha,
    runSubmit
  };
}
