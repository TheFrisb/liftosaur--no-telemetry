import { JSX, useEffect, useState } from "react";
import { View } from "react-native";
import QRCode from "qrcode";
import { SvgXml } from "./primitives/svg";
import { Text } from "./primitives/text";

interface IProgramQrCodeProps {
  url: string;
  size?: number;
  title?: string;
}

export function ProgramQrCode(props: IProgramQrCodeProps): JSX.Element | null {
  const size = props.size ?? 160;
  const [svg, setSvg] = useState<string | undefined>(undefined);
  const [isTooLarge, setIsTooLarge] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsTooLarge(false);
    QRCode.toString(props.url, { type: "svg", margin: 1 })
      .then((result) => {
        if (!cancelled) {
          setSvg(result);
        }
      })
      .catch(() => {
        // Without a server to shorten against, the link carries the whole program, and every
        // non-trivial program overruns QR's ~2.3KB alphanumeric ceiling. Saying so beats a toggle
        // that silently does nothing.
        if (!cancelled) {
          setSvg(undefined);
          setIsTooLarge(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [props.url]);

  if (isTooLarge) {
    return (
      <View className="mt-1">
        {props.title && <Text className="text-xs text-text-secondary">{props.title}</Text>}
        <Text className="text-xs text-text-secondary">Program is too large to fit in a QR code.</Text>
      </View>
    );
  }

  if (!svg) {
    return null;
  }

  return (
    <View className="mt-1">
      {props.title && <Text className="text-xs text-text-secondary">{props.title}</Text>}
      <SvgXml xml={svg} width={size} height={size} />
    </View>
  );
}
