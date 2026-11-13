export function MorningBedroomCover() {
  return (
    <svg
      className="diorama__svg"
      viewBox="0 0 360 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="bedFloor" x1="60" y1="120" x2="295" y2="195" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e8dfd2" />
          <stop offset="100%" stopColor="#cfc2af" />
        </linearGradient>
        <linearGradient id="bedWallLeft" x1="56" y1="36" x2="180" y2="145" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#efe8dc" />
          <stop offset="100%" stopColor="#d8cebe" />
        </linearGradient>
        <linearGradient id="bedWallRight" x1="180" y1="36" x2="304" y2="145" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#dfd5c7" />
          <stop offset="100%" stopColor="#c9beb0" />
        </linearGradient>
        <linearGradient id="morningSky" x1="185" y1="36" x2="275" y2="105" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#cde3f0" />
          <stop offset="55%" stopColor="#f8ebe0" />
          <stop offset="100%" stopColor="#fff7eb" />
        </linearGradient>
        <linearGradient id="sunBeam" x1="230" y1="72" x2="138" y2="178" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff7e6" stopOpacity="0.52" />
          <stop offset="70%" stopColor="#f5e6cf" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#f5e6cf" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="curtainSage" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#699a88" />
          <stop offset="100%" stopColor="#4c7a69" />
        </linearGradient>
        <linearGradient id="blanketPink" x1="100" y1="125" x2="155" y2="160" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#dfb0ae" />
          <stop offset="100%" stopColor="#c58c8a" />
        </linearGradient>
      </defs>

      {/* 底部投影与微缩剖面底座厚度 */}
      <ellipse cx="180" cy="195" rx="134" ry="13" fill="#5c4d41" fillOpacity="0.14" />
      <path d="M54 146 L180 198 L180 206 L54 154 Z" fill="#b8a895" />
      <path d="M306 146 L180 198 L180 206 L306 154 Z" fill="#9f8e7b" />

      {/* 等距木地板 */}
      <path d="M54 146 L180 94 L306 146 L180 198 Z" fill="url(#bedFloor)" stroke="#f6efe5" strokeWidth="1.2" />
      {/* 地板木纹斜线 */}
      <g stroke="#bfb09c" strokeOpacity="0.45" strokeWidth="0.8">
        <path d="M86 133 L212 185" />
        <path d="M118 120 L244 172" />
        <path d="M149 107 L275 159" />
      </g>

      {/* L 型奶油墙体剖面 */}
      <path d="M54 146 L54 74 L180 22 L180 94 Z" fill="url(#bedWallLeft)" />
      <path d="M180 94 L180 22 L306 74 L306 146 Z" fill="url(#bedWallRight)" />
      {/* 墙顶剖面边缘高光 */}
      <path d="M50 72 L180 18 L310 72 L306 74 L180 22 L54 74 Z" fill="#f7f2ea" />
      <path d="M50 72 L54 74 L54 146 L50 144 Z" fill="#d3c8b8" />
      <path d="M310 72 L306 74 L306 146 L310 144 Z" fill="#b3a697" />
      {/* 踢脚线 */}
      <path d="M54 141 L180 89 L306 141" stroke="#f5efe6" strokeWidth="2.5" />

      {/* 右后墙大窗与晨曦树影 */}
      <path d="M204 42 L262 66 L262 114 L204 90 Z" fill="url(#morningSky)" stroke="#eee8de" strokeWidth="2.2" />
      {/* 窗外枝叶剪影 */}
      <g fill="#7ba37e" fillOpacity="0.72">
        <circle cx="216" cy="74" r="9" />
        <circle cx="226" cy="68" r="10" />
        <circle cx="212" cy="84" r="7" />
        <circle cx="234" cy="80" r="8" />
      </g>
      <circle cx="247" cy="70" r="9" fill="#fffaf0" fillOpacity="0.85" />
      {/* 窗框中挺与窗台暖气片 */}
      <path d="M233 54 V102" stroke="#ece6dc" strokeWidth="1.8" />
      <path d="M202 91 L264 117" stroke="#f4eee5" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M208 98 L258 119 L258 134 L208 113 Z" fill="#ede7dd" stroke="#d0c6b8" strokeWidth="0.9" />

      {/* 纱帘与莫兰迪鼠尾草绿窗帘 */}
      <path d="M210 43 L256 62 L256 125 L210 106 Z" fill="#ffffff" fillOpacity="0.34" />
      <path d="M196 36 L270 67" stroke="#b9a487" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M198 38 L211 43 L211 114 L198 109 Z" fill="url(#curtainSage)" />
      <path d="M255 61 L268 67 L268 138 L255 133 Z" fill="url(#curtainSage)" />
      <path d="M203 40 V110 M207 42 V112 M259 63 V134 M263 65 V136" stroke="#3c6657" strokeOpacity="0.45" strokeWidth="0.9" />

      {/* 晨光透窗斜射光束 */}
      <path d="M206 90 L260 113 L188 188 L108 156 Z" fill="url(#sunBeam)" />

      {/* 中央浅米色编织地毯与白色拖鞋 */}
      <path d="M126 146 L186 121 L248 147 L188 173 Z" fill="#efe6d7" stroke="#dfd3c2" strokeWidth="1" />
      <ellipse cx="170" cy="148" rx="4.5" ry="2.4" transform="rotate(-18 170 148)" fill="#faf6ef" stroke="#d5cab9" strokeWidth="0.7" />
      <ellipse cx="179" cy="153" rx="4.5" ry="2.4" transform="rotate(-12 179 153)" fill="#faf6ef" stroke="#d5cab9" strokeWidth="0.7" />

      {/* 左墙装饰挂画 */}
      <g>
        <path d="M90 88 L112 79 L112 103 L90 112 Z" fill="#f7f1e7" stroke="#cfbda7" strokeWidth="1.2" />
        <circle cx="101" cy="95" r="4.5" fill="#779f8e" fillOpacity="0.7" />
        <path d="M122 75 L144 66 L144 90 L122 99 Z" fill="#f7f1e7" stroke="#cfbda7" strokeWidth="1.2" />
        <path d="M133 88 Q133 78 137 76 Q131 79 129 86 Z" fill="#c99392" fillOpacity="0.75" />
      </g>

      {/* 左下角原木床铺、蓬松被褥与藕粉针织盖毯 */}
      <g>
        {/* 床架侧面与床脚 */}
        <path d="M68 143 L118 164 L162 146 L112 125 Z" fill="#dfd5c6" />
        <path d="M68 143 L118 164 L118 174 L68 153 Z" fill="#d4c0a5" />
        <path d="M118 164 L162 146 L162 156 L118 174 Z" fill="#bfa88c" />
        <path d="M70 153 V159 M118 173 V179 M160 155 V161" stroke="#9e8569" strokeWidth="2.4" strokeLinecap="round" />
        {/* 蓬松白被与枕头 */}
        <path d="M72 137 Q96 122 118 131 L156 144 Q138 158 118 160 Q92 156 72 137 Z" fill="#f6f0e6" />
        <ellipse cx="90" cy="133" rx="12" ry="6" transform="rotate(-18 90 133)" fill="#fbf7f0" stroke="#e4dacb" strokeWidth="0.8" />
        <ellipse cx="106" cy="126" rx="10" ry="5" transform="rotate(-18 106 126)" fill="#e7c6c4" />
        {/* 藕粉针织毯 */}
        <path d="M104 148 Q128 136 155 144 Q146 156 124 161 Q110 157 104 148 Z" fill="url(#blanketPink)" />
      </g>

      {/* 墙角木架小绿植 */}
      <g>
        <path d="M174 102 V116 M183 102 V116" stroke="#c3ae92" strokeWidth="1.6" />
        <ellipse cx="178.5" cy="99" rx="6.5" ry="4" fill="#6b9482" />
        <circle cx="175" cy="92" r="5" fill="#5e875c" />
        <circle cx="182" cy="93" r="4.5" fill="#709b6c" />
        <circle cx="178" cy="88" r="4.5" fill="#81ad7b" />
      </g>

      {/* 右侧梳妆书桌、墙上层板与搭着开衫的转椅 */}
      <g>
        {/* 墙上两层木搁板 */}
        <path d="M270 96 L298 108" stroke="#cbb89e" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M270 109 L298 121" stroke="#cbb89e" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="277" cy="105" r="3.5" fill="#689265" />
        {/* 桌面与桌腿 */}
        <path d="M242 134 L268 123 L302 137 L276 148 Z" fill="#e6d7c3" stroke="#cbb89e" strokeWidth="0.8" />
        <path d="M244 135 V158 M274 148 V171 M299 138 V160" stroke="#b9a184" strokeWidth="2" strokeLinecap="round" />
        {/* 桌面圆镜与莫兰迪绿小台灯 */}
        <ellipse cx="274" cy="128" rx="6.5" ry="9" fill="#d9e5ea" stroke="#9d8b78" strokeWidth="1.2" />
        <path d="M289 135 V125 Q292 122 295 125" stroke="#537d6e" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="295" cy="126" r="2.6" fill="#5a8f7b" />
        {/* 椅背搭着粉色开衫 */}
        <path d="M248 144 Q254 134 261 142 L263 158 L249 156 Z" fill="#d79b9c" />
      </g>

      {/* 顶部柔和吸顶灯 */}
      <path d="M180 42 V52" stroke="#aba093" strokeWidth="1" />
      <ellipse cx="180" cy="54" rx="13" ry="5" fill="#f7efe2" stroke="#dfd3c0" strokeWidth="0.9" />
    </svg>
  )
}
