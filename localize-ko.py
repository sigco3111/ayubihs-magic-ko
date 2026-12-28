import pathlib, sys, re

def ed(path, pairs):
    p = pathlib.Path(path); s = p.read_text(encoding='utf-8'); n = 0
    for old, new in pairs:
        c = s.count(old)
        if c == 0:
            if new in s: continue
            print('!! missing', path, old[:60]); sys.exit(1)
        s = s.replace(old, new); n += c
    p.write_text(s, encoding='utf-8'); print('ok', path, n)

# ---- spell names + hints (Chinese -> Korean)
ed('src/spells/blast.ts', [("name: '爆炎'", "name: '폭염'")])
ed('src/spells/firestorm.ts', [("name: '火龙卷'", "name: '불 회오리'")])
ed('src/spells/frost.ts', [("name: '寒潮'", "name: '한파'"),
    ("label: '寒潮范围（米）'", "label: '한파 범위(m)'"),
    ("label: '寒潮脆化'", "label: '한파 취성'")])
ed('src/spells/gravity.ts', [("name: '引力'", "name: '인력'")])
ed('src/spells/lightning.ts', [("name: '落雷'", "name: '낙뢰'"),
    ("hint: '单击劈一道，按住连劈，附近会停电'", "hint: '한 번 누르면 한 줄기, 누르고 있으면 연속으로 내리칩니다. 근처는 정전됩니다'"),
    ("label: '落雷威力'", "label: '낙뢰 위력'"),
    ("label: '停电秒数'", "label: '정전 시간(초)'")])
ed('src/spells/meteor.ts', [("name: '陨石'", "name: '운석'")])
ed('src/spells/quake.ts', [("name: '地裂'", "name: '지진 균열'")])
ed('src/spells/shatter.ts', [("name: '冰封碎城'", "name: '빙결 파성'")])
ed('src/spells/wind.ts', [("name: '狂风'", "name: '광풍'"),
    ("label: '狂风强度'", "label: '광풍 강도'"),
    ("label: '狂风粗细（米）'", "label: '광풍 굵기(m)'")])

# ---- ui/index.ts
ed('src/ui/index.ts', [
    ("blast: '点一下打出去，按住能攒大一倍'", "blast: '한 번 누르면 발사, 누르고 있으면 두 배까지 모입니다'"),
    ("quake: '拍地，裂缝朝准星撕过去，从楼底下过楼就塌'", "quake: '땅을 쳐서 조준점 쪽으로 균열을 찢어 보냅니다. 건물 아래로 지나가면 무너집니다'"),
    ("gravity: '按住把东西吸成一团，松手砸出去'", "gravity: '누르고 있으면 물체를 한 덩어리로 끌어 모으고, 놓으면 던집니다'"),
    ("lightning: '劈在准星上，附近会停电'", "lightning: '조준점에 내리칩니다. 근처는 정전됩니다'"),
    ("wind: '按住起龙卷，跟着准星走，松手甩出去。把火打进风里试试'", "wind: '누르고 있으면 회오리가 생겨 조준점을 따라갑니다. 놓으면 휘둘러 날립니다. 불을 바람에 넣어 보세요'"),
    ("frost: '霜从准星处爬开，冻过的东西一碰就碎。冻完接一发爆炎试试'", "frost: '조준점에서 서리가 번집니다. 얼어붙은 것은 한 대면 부서집니다. 얼린 뒤 폭염을 날려 보세요'"),
    ("firestorm: '按住放火龙卷，跟着准星走，松手炸开'", "firestorm: '누르고 있으면 불 회오리가 나가 조준점을 따라갑니다. 놓으면 터집니다'"),
    ("shatter: '冻住整个街角，再一掌震碎'", "shatter: '길모퉁이를 통째로 얼린 뒤 한 손으로 부숩니다'"),
    ("meteor: '叫一颗陨石砸向准星，站远一点'", "meteor: '조준점으로 운석을 불러 떨어뜨립니다. 멀리 서세요'"),
    ("[['左键', '放魔法，有些要按住'], ['1 到 9、滚轮', '换魔法'], ['W A S D', '走，按住 Shift 跑'], ['空格', '跳'], ['Q', '朝走的方向翻滚'], ['E', '按住腾空'], ['R', '按住倒流时间'], ['Backspace', '整条街恢复原样'], ['Tab', '调节面板'], ['H', '隐藏界面，拍照用'], ['F11', '全屏'], ['Esc', '暂停']]",
     "[['왼쪽 버튼', '마법 사용, 일부는 누르고 있어야 합니다'], ['1~9, 휠', '마법 바꾸기'], ['W A S D', '이동, Shift를 누르면 달리기'], ['스페이스', '점프'], ['Q', '이동 방향으로 구르기'], ['E', '누르면 떠오르기'], ['R', '누르고 있으면 시간 역행'], ['Backspace', '거리 전체를 원래대로'], ['Tab', '조절 패널'], ['H', '인터페이스 숨기기(사진용)'], ['F11', '전체 화면'], ['Esc', '일시정지']]"),
    ("const HELLO = '左键放魔法　数字键换一个　按住 R 倒流　Tab 调节';", "const HELLO = '왼쪽 버튼 마법　숫자키 마법 변경　R 누르고 시간 역행　Tab 조절';"),
    ('<p class="again">点一下画面继续</p>', '<p class="again">화면을 눌러 계속</p>'),
    ('<b>0.0</b><span> 秒</span>', '<b>0.0</b><span> 초</span>'),
    ('<h2>暂停</h2><button class="go">继续</button><p class="how">点画面任何地方，或按回车、空格</p>',
     '<h2>일시정지</h2><button class="go">계속</button><p class="how">화면 아무 곳이나 누르거나 Enter·Space</p>'),
    ("label: '时间流速（慢动作）'", "label: '시간 속도(슬로모션)'"),
    ("label: '鼠标灵敏度'", "label: '마우스 감도'"),
    ("label: '镜头震动'", "label: '카메라 흔들림'"),
    ("say('按住 R，让它自己立回去', 6)", "say('R을 누르고 있으면 스스로 다시 섭니다', 6)"),
    ("say('已经倒到头了', 1.6)", "say('더는 되돌릴 수 없습니다', 1.6)"),
    ("`${Math.round(fN / fT)} 帧　最慢 ${(fMax * 1000).toFixed(1)} 毫秒`", "`${Math.round(fN / fT)} 프레임　최저 ${(fMax * 1000).toFixed(1)}ms`"),
    ("{ 状态: !playing ? '未开始' : paused ? '暂停' : panel.open ? '调节' : '玩', 锁鼠标: document.pointerLockElement === app ? 1 : 0 }",
     "{ 상태: !playing ? '시작 전' : paused ? '일시정지' : panel.open ? '조절' : '플레이', 마우스잠금: document.pointerLockElement === app ? 1 : 0 }"),
])

# ---- ui/boot.ts
ed('src/ui/boot.ts', [
    ("['player', gal ? '系好领带' : '穿上雨衣', 1], ['spells', gal ? '系好领带' : '穿上雨衣', 0.1], ['destruction', '唤醒物理', 4], ['city', '摆放街区', 14], ['render', '铺开湿路面', 0.1], ['fx', '铺开湿路面，点火起尘', 13], ['lights', '收集雨声', 0.1], ['audio', '收集雨声', 0.1], ['ui', '收集雨声', 0.1], ['first', '等天色暗下来', 3.3], ['rehearse', '悄悄排练一次坍塌', 8]",
     "['player', gal ? '넥타이 매기' : '우비 입기', 1], ['spells', gal ? '넥타이 매기' : '우비 입기', 0.1], ['destruction', '물리 깨우기', 4], ['city', '거리 배치', 14], ['render', '젖은 노면 펴기', 0.1], ['fx', '젖은 노면 펴고 불붙이고 먼지 일으키기', 13], ['lights', '빗소리 모으기', 0.1], ['audio', '빗소리 모으기', 0.1], ['ui', '빗소리 모으기', 0.1], ['first', '날이 어두워지길 기다리기', 3.3], ['rehearse', '조용히 붕괴 한 번 예행', 8]"),
    ("message('这台电脑的浏览器打不开三维画面', '需要 WebGL2。请用新版 Chrome 或 Edge，在设置的“系统”里打开“使用图形加速功能”，然后重启浏览器再来。')",
     "message('이 컴퓨터의 브라우저가 3D 화면을 열지 못합니다', 'WebGL2가 필요합니다. 최신 Chrome이나 Edge에서 설정의 \\'시스템\\'에서 \\'그래픽 가속 사용\\'을 켜고 브라우저를 다시 시작하세요.')"),
    ("message('浏览器没有用上显卡', '现在画面由处理器硬算，会慢到没法玩。请在 Chrome 地址栏打开 chrome://settings/system，开启“使用图形加速功能”后重启浏览器；如果已经开着，多半是显卡驱动没装好。')",
     "message('브라우저가 그래픽카드를 쓰지 못합니다', '지금은 화면을 CPU가 계산해서 플레이하기 어려울 만큼 느립니다. Chrome 주소창에서 chrome://settings/system을 열어 \\'그래픽 가속 사용\\'을 켜고 브라우저를 다시 시작하세요. 이미 켜져 있다면 그래픽 드라이버 문제일 가능성이 큽니다.')"),
    ("link('仍然进入（会非常慢）'", "link('그래도 들어가기(아주 느립니다)'"),
    ("say.textContent = STAGES[i][1] + '（比平时慢，还在继续）';", "say.textContent = STAGES[i][1] + '(평소보다 느립니다. 계속 진행 중)';"),
    ("say.textContent = '点击开始';", "say.textContent = '클릭해서 시작';"),
    ("link('重新载入'", "link('다시 불러오기'"),
])

# ---- ui/panel.ts
ed('src/ui/panel.ts', [
    ("[['auto', '自动'], ['ultra', '极高'], ['high', '高'], ['medium', '中'], ['low', '低']]",
     "[['auto', '자동'], ['ultra', '최고'], ['high', '높음'], ['medium', '중간'], ['low', '낮음']]"),
    ("el('header', '', '调节'), x = el('button', 'x', '关闭')", "el('header', '', '조절'), x = el('button', 'x', '닫기')"),
    ("back = el('button', '', '恢复默认')", "back = el('button', '', '기본값으로')"),
    ("el('span', '', '双击一行恢复那一项')", "el('span', '', '한 줄을 두 번 누르면 그 항목이 복구됩니다')"),
    ("f.append(el('legend', '', '画质'))", "f.append(el('legend', '', '화질'))"),
    ("'极高要一块好显卡，卡就换回自动。'", "'최고는 좋은 그래픽카드가 필요합니다. 끊기면 자동으로 돌아갑니다.'"),
    ("'刷新页面后全部生效。'", "'새로고침해야 모두 적용됩니다.'"),
    ("'阴影精细度、碎块数量要刷新页面才换；低档还会关掉人偶、车站、新特效和细碎断口。'",
     "'그림자 정밀도와 파편 수는 새로고침해야 바뀝니다. 낮음에서는 인형·역·새 효과·잔 파편이 꺼집니다.'"),
    ("el('span', '', '显示帧率')", "el('span', '', '프레임 표시')"),
])

# ---- audio + character + render tuning labels
ed('src/audio/index.ts', [("label: '总音量'", "label: '전체 음량'"), ("label: '特效音量'", "label: '효과음 음량'"), ("label: '环境音量'", "label: '환경음 음량'")])
ed('src/audio/music.ts', [("label: '音乐音量'", "label: '음악 음량'"), ("label: '配乐'", "label: '배경음악'"),
    ("LABELS = ['关', '黄昏', '风暴', '玻璃']", "LABELS = ['끔', '황혼', '폭풍', '유리']")])
ed('src/character/move.ts', [("label: '冲刺中点射，出手后马上回到全速'", "label: '달리며 쏘면 발사 후 바로 전속력'" )])
ed('src/render/index.ts', [("label: '整体亮度'", "label: '전체 밝기'")])

# ---- index.html
ed('index.html', [
    ('<html lang="zh-CN">', '<html lang="ko">'),
    ('<title>Ayubihs Magic · YOLOW92</title>', '<title>아유비즈 매직 · YOLOW92</title>'),
    ('content="Ayubihs Magic，YOLOW92 做的魔法拆迁沙盒：拆掉整个路口，再按住 R 让它倒回来"',
     'content="아유비즈 매직, YOLOW92가 만든 마법 철거 샌드박스: 교차로를 통째로 부수고 R을 눌러 되돌립니다"'),
    ('<p class="by">YOLOW92 作品</p>', '<p class="by">YOLOW92 작품</p>'),
    ('<p class="say">正在载入</p>', '<p class="say">불러오는 중</p>'),
])
print('done')
