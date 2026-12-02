#!/usr/bin/env python3
"""배경 음악(국악 잔잔한 연주곡) 곡 목록 — 유튜브에서 영상을 찾아 bgm_data.js 로 쓴다.

  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py            # 영상이 없는 곡만 찾기(이미 찾은 것은 그대로)
  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py --offline  # 검색 없이 이미 찾은 영상으로 다시 쓰기
  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py --all      # 전부 다시 찾기
  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py --check    # 있는 영상이 아직 퍼가기 되는지만 확인
  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py --list     # 곡 이름 ↔ 영상 제목 · 채널 대조표(검색 없음)

old_game_training 의 tools/find_music.py(길보드)와 같은 방법:
  · 유튜브 검색 결과(ytInitialData)의 앞쪽 영상 가운데 제목에 꼭 들어갈 낱말이 있고 길이가 맞는 것을 고른다.
  · 공식 채널(국립국악원 · 국립부산국악원 · 국립남도국악원 · 국악방송 · KBS 등, OFFICIAL)의 영상을 먼저 고르고,
    없을 때만 다른 채널을 쓴다(자료에 official: false 로 남김).
  · 퍼가기 확인: oEmbed 가 200 이고, 영상 쪽 정보(ytInitialPlayerResponse)의 playableInEmbed 가 true 인 것만 넣는다.
  · 검색으로는 이름에 맞는 영상이 안 골라지는 곡은 PIN 에 영상을 못박는다(그 영상의 제목 · 채널 · 길이는 oEmbed · 영상 쪽에서 읽음).
  · VOL: 곡마다 음량 배율(가사 있는 노래가 연주곡보다 크게 들리는 것을 조금 줄임) — 자료의 vol 로 가고 bgm.js 가 곱한다.
결과: ../bgm_data.js (window.BJ_BGM) — 표준 라이브러리만 쓴다. 찾은 영상은 bgm_found.json 에 남겨 다시 찾지 않는다.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "bgm_data.js")
FOUND = os.path.join(HERE, "bgm_found.json")
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
      "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8"}

OFFICIAL = ["국립국악원", "National Gugak Center", "국립부산국악원", "국립남도국악원", "국립민속국악원", "국악방송",
            "KBS", "EBS", "아리랑", "Arirang", "국립국악관현악단", "서울돈화문국악당", "문화재청", "국가유산청", "한국문화재재단",
            "국가유산진흥원", "KTV", "KOEI", "コーエーテクモ", "Koei Tecmo",
            # 12-02 무협 드라마 · 클래식: 방송사 · 음반사 · 악단 · 음반사가 올리는 자동 채널(- Topic)
            "TVB", "華星唱片", "Capital Artists", "滾石唱片", "ROCK RECORDS", "CROWN 娛樂", "Sam Hui", "- Topic",
            "Deutsche Grammophon", "DW Classical", "Warner Classics", "Sony Classical", "Decca", "Naxos", "medici",
            "Philharmoni", "crediatv", "Seong-Jin Cho", "hr-Sinfonieorchester",
            # 12-03 재즈 · 라운지(카드방): 연주자 · 음반사 공식 채널
            "Dave Brubeck", "Miles Davis", "Bill Evans", "Thelonious Monk", "Duke Ellington", "Cannonball Adderley",
            "Stan Getz", "Herbie Hancock", "Blue Note", "Verve", "VEVO",
            # 12-03 도박 영화: 타짜 OST 음반사(오감엔터테인먼트) · 음반사 자동 채널
            "OGAM", "Universal Music", "張國榮 Leslie Cheung", "Timeless Music Hong Kong"]

# 테이프: (열쇠, 이름, 한 줄, [(곡, 한 줄, 검색 낱말, 제목에 꼭 있어야 할 낱말들, 최소 초, 최대 초)])
TAPES = [
    ("jeongak", "정악 · 대금", "궁중과 선비의 음악 — 느리고 고요한 정악, 대금 독주",
     [("수제천", "「하늘처럼 영원한 수명」 — 정악의 으뜸, 피리가 이끄는 관악합주", "수제천 국립국악원", ["수제천"], 240, 2400),
      ("영산회상 — 상령산", "선비들이 풍류방에서 타던 모음곡의 첫 곡", "영산회상 상령산 국립국악원", ["상령산"], 240, 2400),
      ("영산회상", "줄풍류 — 거문고 · 가야금 · 대금이 함께", "영산회상 국립국악원 토요명품공연", ["영산회상"], 300, 3600),
      ("청성곡", "대금 독주 — 높고 맑은 소리(청성자진한잎)", "청성곡 대금 독주", ["청성"], 150, 1500),
      ("평조회상 — 타령 · 군악", "관악 영산회상의 끝 두 곡 — 밝고 넉넉한 가락", "평조회상 국립국악원", ["평조회상"], 240, 3600),
      ("보허자", "「허공을 걷는 이」 — 고려 때 들어온 당악", "보허자 국립국악원", ["보허자"], 240, 2400),
      ("여민락", "세종이 지은 「백성과 함께 즐김」", "여민락 국립국악원 토요명품공연", ["여민락"], 180, 4800),
      ("천년만세", "가곡 반주 뒤에 타던 경쾌한 정악", "천년만세 국립국악원", ["천년만세"], 150, 1800)]),
    ("sanjo", "가야금 · 거문고 산조 · 민요", "느린 진양조에서 휘모리로 — 한 사람이 혼자 타는 민속 기악, 민요 가락 연주",
     [("가야금 산조 (성금연류)", "느린 진양조로 시작하는 가야금 독주", "가야금 산조 성금연류", ["산조"], 300, 3600),
      ("가야금 산조 (김죽파류)", "가장 길고 깊은 가야금 산조", "가야금산조 김죽파류", ["산조"], 300, 3600),
      ("거문고 산조 (한갑득류)", "술대로 내리치는 묵직한 거문고 소리", "거문고 산조 한갑득류", ["거문고"], 300, 3600),
      ("거문고 산조 (신쾌동류)", "거문고 산조의 다른 가락", "거문고산조 신쾌동류", ["거문고"], 300, 3600),
      ("대금 산조", "대금으로 부는 산조 — 청이 떨리는 소리", "대금산조 서용석류", ["대금"], 300, 3600),
      ("아리랑 (25현 가야금 독주)", "25현 가야금 독주를 위한 「아리랑」", "아리랑 가야금 독주 KBS", ["아리랑"], 120, 1500),
      ("도라지 (가야금 연주)", "민요 도라지타령 가락", "도라지타령 가야금 연주", ["도라지"], 90, 1200),
      ("한오백년 (연주)", "강원 민요 — 느린 한의 가락", "한오백년 가야금 연주", ["한오백년"], 120, 1500)]),
    ("haegeum", "해금 · 명상 국악", "두 줄 해금과 잔잔한 퓨전 국악 — 쉬며 듣는 소리",
     [("해금 산조", "두 줄로 타는 해금의 산조", "해금산조 지영희류", ["해금"], 300, 3600),
      ("비에 젖은 해금", "강은일 — 비 오는 날의 잔잔한 해금 독주", "비에 젖은 해금 강은일 국립국악원", ["해금"], 150, 3600),
      ("국악 명상 음악 ①", "국립국악원이 만든 명상 음악 — 긴 숨의 국악기 소리", "국립국악원 국악 명상 음악 ①", ["명상"], 300, 4800),
      ("국악 명상 음악 ②", "국립국악원 명상 음악 두 번째 — 편히 쉬는 소리", "국립국악원 국악 명상 음악 ②", ["명상"], 300, 3600),
      ("대금 명상", "대금 한 대로 길게 부는 소리", "대금 명상 음악", ["대금"], 300, 3600),
      ("생황 · 단소 — 수룡음", "생황과 단소의 이중주", "수룡음 생황 단소 병주", ["수룡음"], 120, 2400)]),
    ("guqin", "고금(古琴) · 다도 음악", "일곱 줄 고금과 찻자리 음악 — 대국 전 마음을 고르는 소리",
     [("유수(流水)", "고금 명곡 — 흐르는 물(관평호 연주)", "管平湖 流水 Topic", ["流水"], 180, 1800),
      ("광릉산(廣陵散)", "고금 명곡 — 혜강이 마지막에 탔다는 곡(관평호 연주)", "管平湖 广陵散 Topic", ["广陵散"], 240, 1800),
      ("평사낙안(平沙落雁)", "모래톱에 내려앉는 기러기(궁이 연주)", "龚一 平沙落雁 Topic", ["平沙落雁"], 180, 1800),
      ("매화삼농(梅花三弄)", "매화를 세 번 노래함(궁이 연주)", "龚一 梅花三弄 Topic", ["梅花三弄"], 180, 1800),
      ("다도 음악", "찻자리에서 듣는 잔잔한 연주", "다도 음악 국악 차 명상", ["차"], 300, 3600),
      ("고산유수(高山流水)", "백아와 종자기의 지음(知音) 이야기", "古琴 高山流水", ["高山流水"], 180, 1800)]),
    # 2026-11-28 사용자: 「코에이의 삼국지풍도 괜찮고 국악풍도 괜찮고」 — 그 시절 PC 게임 「삼국지」(코에이) 음악
    ("samguk", "삼국지 · 동양풍", "그 시절 코에이 「삼국지」 음악 — 천하를 겨루는 판 앞에서",
     [("삼국지 II", "코에이 「삼국지 II」(1989) 음악", "삼국지2 코에이 음악 BGM", ["삼국지"], 90, 3600),
      ("삼국지 III", "칸노 요코가 지은 「삼국지 III」(1992) 음악", "三國志III BGM 菅野よう子", ["三國志"], 90, 3600),
      ("삼국지 IV", "칸노 요코 「삼국지 IV」(1994) — 대륙의 바람", "三國志IV BGM 菅野よう子", ["三國志"], 90, 3600),
      ("삼국지 V", "「삼국지 V」(1995) 음악", "三國志V BGM", ["三國志"], 90, 3600),
      ("삼국지 VI", "「삼국지 VI」(1998) 음악", "三國志VI BGM", ["三國志"], 90, 3600),
      ("삼국지 VII", "「삼국지 VII」(2000) 음악", "三國志VII BGM", ["三國志"], 90, 3600),
      ("삼국지 30주년 기념 영상", "코에이 공식 — 「삼국지」 30주년 기념 영상의 음악", "三國志 30周年記念ムービー コーエーテクモ", ["三國志"], 120, 5400)]),
    # 2026-11-29 음악 콘셉트(수련장 세션): 기원 바둑 = 낮은 거문고 · 가야금, 느리고 여백 많은 곡
    ("hyeonak", "거문고 · 가야금 — 기원", "낮은 거문고와 가야금의 느린 줄풍류 — 여백이 많은 기원의 소리",
     [("영산회상 — 상령산", "영산회상의 첫 곡 — 느리고 여백 많은 가락", "영산회상 상령산 국립국악원 토요명품공연", ["영산회상"], 300, 4800),
      ("중광지곡", "선비의 방에서 타던 줄풍류", "중광지곡 국립국악원", ["중광지곡"], 300, 4800),
      # 12-03: 「거문고 다스름」으로 골라졌던 영상이 가야금 산조(다스름~자진모리)여서 거문고 독주 정악으로 바꿈
      ("거문고 독주 — 웃도드리", "거문고 혼자 타는 정악 — 낮고 단정한 가락", "거문고 독주 웃도드리 국립국악원", ["웃도드리"], 180, 1500),
      ("거문고 산조 (신쾌동류 · 김영재)", "느린 진양조부터 — 묵직한 거문고 산조", "신쾌동류 거문고산조 김영재 국립국악원", ["거문고"], 240, 3600),
      ("영산회상 타령 (가야금 · 대금)", "가야금과 대금이 주고받는 정악 가락", "영산회상 타령 가야금 대금 국악콘서트 판", ["가야금"], 180, 3600),
      ("청성자진한잎", "가곡 선율을 기악으로 옮긴 높고 맑은 정악", "청성자진한잎 국립부산국악원", ["자진한잎"], 180, 2400)]),
    # 야외 장기 = 장구 장단을 절제해서 넣은 산뜻한 풍류(시끌벅적하지 않게 — 취타 · 사물놀이는 넣지 않음)
    ("pungnyu", "풍류 · 장구 — 마당 · 장터", "장구 장단이 가볍게 받쳐 주는 산뜻한 풍류 — 마당과 장터의 소리",
     # 길군악은 찾은 영상이 시끄러운 취타와 붙어 있어 뺌(11-29)
     [("길타령", "길군악에 이어지는 흥겨운 가락", "길타령 국립국악원", ["길타령"], 90, 1800),
      ("계면가락도드리", "가볍게 되풀이되는 도드리 장단(양청도드리로 이어짐)", "계면가락도드리 국립국악원", ["도드리"], 120, 1800),
      ("천년만세 (계면 · 양청도드리)", "밝은 도드리 가락 — 국립국악원 음원", "양청도드리 국립국악원", ["도드리"], 120, 1800),
      ("경풍년", "「풍년을 기뻐함」 — 밝은 관악", "경풍년 국립국악원", ["경풍년"], 120, 1800),
      # 12-03: 「가야금 병주」로 골라졌던 영상이 해금 · 거문고 산조 병주(무르익), 「해금 민요」는 창작곡 「편지」여서 바꿈
      ("가야금 · 거문고 병주 — 청보", "가야금과 거문고가 주고받는 가락", "가야금 거문고 병주 청보 국악콘서트 판", ["병주"], 120, 1800),
      ("해금 독주 — 아리랑 연곡", "장구 장단에 맞춰 해금으로 타는 아리랑 가락", "해금독주 아리랑 연곡 김영재", ["아리랑"], 90, 1800)]),
    # AI 대국 · 분석 = 멜로디가 거의 없는 명상형 — 중요한 수를 고민할 때 튀지 않게
    ("myeongsang", "명상 · 여백 — 대국 · 분석", "멜로디를 아낀 긴 숨의 소리 — 수를 읽을 때 방해하지 않게",
     [("대금 명상", "멜로디를 아낀 긴 대금 소리", "대금 명상 1시간", ["대금"], 1200, 10800),
      ("가야금 명상", "느리게 사라지는 가야금 줄소리", "가야금 명상 음악 1시간", ["명상"], 1200, 10800),
      ("단소 명상", "단소 한 대의 긴 숨", "단소 명상 음악", ["단소"], 300, 7200),
      ("생황 독주 — 풍향", "생황 한 대의 화음이 길게 이어지는 소리", "생황독주 풍향 KBS국악관현악단", ["생황"], 300, 7200),
      ("집중 국악", "공부 · 집중용 잔잔한 국악", "집중 국악 명상 음악 공부", ["국악"], 1200, 10800)]),
    # 2026-12-02 사용자: 「바둑 음악은 초류향, 소호강호, 동방불패, 의천도룡기 중에 대표적인 거랑 잔잔한 거 넣어 줘」
    ("wuxia", "무협 · 초류향 · 소호강호", "그 시절 무협 드라마 · 영화 노래 — 초류향 · 소호강호 · 동방불패 · 의천도룡기",
     [("초류향 (주제가)", "1979 TVB 「초류향」 — 정소추가 부른 주제가", "楚留香 主題曲 鄭少秋", ["楚留香"], 150, 400),
      ("유향한 (초류향 삽입곡)", "「초류향」의 느린 삽입곡 「留香恨」", "留香恨 鄭少秋 楚留香", ["留香恨"], 150, 400),
      ("초류향 (고쟁 연주)", "초류향 주제가를 고쟁으로 잔잔하게", "楚留香 古箏 演奏", ["楚留香", "古"], 90, 600),
      ("창해일성소 (소호강호)", "1990 영화 「소호강호」 — 허관걸 「滄海一聲笑」", "許冠傑 滄海一聲笑 電影笑傲江湖主題曲", ["滄海一聲笑", "笑傲江湖"], 120, 400),
      ("소호강호곡 (금소합주)", "1996 TVB 「소호강호」 — 호위립이 지은 고금 · 퉁소 합주 원곡", "胡偉立 笑傲江湖曲 琴箫合奏", ["笑傲江湖"], 90, 900),
      ("지기금조소 (동방불패)", "1992 영화 「동방불패」 — 「只記今朝笑」", "只記今朝笑 東方不敗 呂珊", ["今朝笑"], 120, 400),
      ("도검여몽 (의천도룡기)", "1994 「의천도룡기」 주제가 — 주화건 「刀劍如夢」", "刀劍如夢 周華健 倚天屠龍記", ["刀劍如夢"], 150, 400),
      ("의천도룡기 (연주)", "「의천도룡기」 주제가 가락을 악기로만", "倚天屠龍記 主題曲 INSTRUMENTAL 純音樂", ["倚天屠龍記"], 120, 600)]),
    # 2026-12-02 사용자: 「클래식도 좋다 대표 클래식 다 넣어 줘 — 분류로 선택하게」 → 피아노 · 바로크 · 관현악 세 테이프
    ("piano", "클래식 · 피아노", "누구나 아는 피아노 명곡 — 조용히 수를 읽을 때",
     [("월광 소나타 1악장", "베토벤 — 달빛 아래 느린 셋잇단음", "Beethoven Moonlight Sonata 1st movement Adagio sostenuto", ["Moonlight"], 300, 600),
      ("달빛", "드뷔시 「베르가마스크 모음곡」의 「달빛」", "Debussy Clair de lune", ["Clair de lune"], 240, 480),
      ("녹턴 Op.9-2", "쇼팽 — 가장 널리 알려진 녹턴", "Chopin Nocturne Op. 9 No. 2", ["Nocturne"], 200, 420),
      ("짐노페디 1번", "사티 — 느리고 텅 빈 왈츠", "Satie Gymnopédie No. 1", ["Gymnop"], 120, 360),
      ("엘리제를 위하여", "베토벤의 작은 피아노곡", "Beethoven Für Elise", ["Elise"], 150, 360),
      ("트로이메라이", "슈만 「어린이 정경」 — 꿈", "Schumann Träumerei Kinderszenen", ["Träumerei"], 120, 360),
      ("사랑의 꿈 3번", "리스트 — 노래하는 피아노", "Liszt Liebestraum No. 3", ["Liebestraum"], 200, 480),
      ("골드베르크 변주곡 — 아리아", "바흐 — 잠 못 드는 밤을 위한 아리아", "Bach Goldberg Variations Aria", ["Goldberg"], 120, 420)]),
    ("baroque", "클래식 · 바로크 · 현악", "바흐 · 비발디 · 헨델 — 단정하게 흐르는 현악",
     [("G선상의 아리아", "바흐 관현악 모음곡 3번의 「아리아」", "Bach Air on the G String", ["Air"], 180, 420),
      ("캐논", "파헬벨 「캐논 D장조」", "Pachelbel Canon in D", ["Canon"], 180, 420),
      ("사계 — 봄", "비발디 「사계」 중 봄", "Vivaldi Four Seasons Spring", ["Spring"], 180, 720),
      ("무반주 첼로 모음곡 1번 — 프렐류드", "바흐 — 첼로 한 대의 프렐류드", "Bach Cello Suite No. 1 Prelude", ["Prelude"], 120, 300),
      ("예수, 인간 소망의 기쁨", "바흐 칸타타 147번의 코랄 — 피아노 편곡", "Bach Jesu Joy of Man's Desiring", ["Jesu"], 150, 420),
      ("울게 하소서", "헨델 오페라 「리날도」의 느리고 깊은 아리아", "Handel Lascia ch'io pianga", ["Lascia"], 150, 480),
      ("아다지오 G단조", "알비노니(자초토) — 장엄한 현악 아다지오", "Albinoni Adagio in G minor", ["Adagio"], 300, 720),
      ("아이네 클라이네 나흐트무지크", "모차르트 「작은 밤의 음악」 1악장", "Mozart Eine kleine Nachtmusik 1st movement", ["Nachtmusik"], 240, 600)]),
    ("orchestra", "클래식 · 관현악", "교향곡 · 발레 · 왈츠 — 대표 관현악 명곡",
     [("신세계 교향곡 2악장", "드보르자크 — 잉글리시 호른의 「라르고」", "Dvořák Symphony No. 9 New World 2nd movement Largo", ["Largo"], 480, 900),
      ("운명 교향곡 1악장", "베토벤 교향곡 5번 — 빠 빠 빠 밤", "Beethoven Symphony No. 5 Allegro con brio", ["Symphony No. 5"], 360, 600),
      ("백조의 호수", "차이콥스키 — 백조 주제(정경)", "Tchaikovsky Swan Lake Scene", ["Swan Lake"], 150, 480),
      ("꽃의 왈츠", "차이콥스키 「호두까기 인형」", "Tchaikovsky Waltz of the Flowers Nutcracker", ["Flowers"], 300, 480),
      ("아름답고 푸른 도나우", "요한 슈트라우스 2세의 왈츠", "Strauss The Blue Danube", ["Danube"], 480, 720),
      ("아침의 기분", "그리그 「페르 귄트」 — 아침", "Grieg Peer Gynt Morning Mood", ["Morning"], 180, 360),
      ("타이스의 명상곡", "마스네 — 바이올린이 노래하는 간주곡", "Massenet Meditation Thaïs", ["Meditation"], 240, 480),
      ("백조", "생상스 「동물의 사육제」 — 첼로", "Saint-Saëns The Swan cello", ["Swan"], 120, 300),
      ("볼레로", "라벨 — 한 가락이 점점 커지는 곡", "Ravel Boléro", ["Bol"], 780, 1200),
      ("몰다우", "스메타나 「나의 조국」 — 블타바 강", "Smetana Ma vlast Vltava Moldau", ["Vltava"], 600, 960)]),
    # 2026-12-03 놀이판 카드방(블랙잭 · 바카라 · 포커) — 그 시절 재즈 명반, 연주자 · 음반사 공식 채널
    ("jazz", "재즈 · 라운지", "그 시절 재즈 명반 — 카드 테이블 옆 라운지의 소리",
     [("테이크 파이브", "데이브 브루벡 4중주 — 5박자 색소폰 가락", "Dave Brubeck Take Five", ["Take Five"], 240, 480),
      ("블루 인 그린", "마일스 데이비스 「Kind of Blue」의 느린 발라드", "Miles Davis Blue in Green", ["Blue in Green"], 240, 480),
      ("왈츠 포 데비", "빌 에반스 트리오 — 맑은 피아노 왈츠", "Bill Evans Waltz for Debby", ["Debby"], 240, 540),
      ("라운드 미드나잇", "델로니어스 몽크 — 한밤의 피아노", "Thelonious Monk Round Midnight", ["Midnight"], 150, 480),
      ("인 어 센티멘털 무드", "듀크 엘링턴 · 존 콜트레인 — 부드러운 색소폰", "Duke Ellington John Coltrane In a Sentimental Mood", ["Sentimental"], 180, 420),
      ("어텀 리브스", "캐논볼 애덜리 · 마일스 데이비스 「Somethin' Else」", "Cannonball Adderley Autumn Leaves", ["Autumn"], 480, 780),
      ("원 노트 삼바", "스탄 게츠 · 찰리 버드 「Jazz Samba」 — 보사노바", "Stan Getz Charlie Byrd One Note Samba Verve", ["Samba"], 240, 480),
      ("캔털루프 아일랜드", "허비 행콕 — 느긋한 피아노 리프", "Herbie Hancock Cantaloupe Island", ["Cantaloupe"], 240, 480)]),
    # 2026-12-03 사용자: 「타짜나 홍콩 도박 영화 배경음악도 넣어 줘」 — 타짜(2006, 장영규) OST는 음반사 음원, 홍콩 「賭神」 계열
    # 같은 날 사용자 「영웅본색도」 → 영웅본색 주제가 · 연주 · 2편 주제가, 「첩혈쌍웅도」 → 주제가 · 영화 음악을 더하고 테이프 이름에 넣음, 「도신2 · 도협도」 → 둘 다 공식 음원이 없어 비공식 영상
    ("gamble", "도박 · 홍콩 영화 — 타짜 · 賭神 · 영웅본색 · 첩혈쌍웅", "판이 기울 때 — 「타짜」와 그 시절 홍콩 영화(賭神 · 賭俠 · 賭神 2 · 영웅본색 · 첩혈쌍웅) 음악",
     [("타짜 — Intro", "2006 영화 「타짜」 — 장영규가 지은 여는 음악", "장영규 타짜 Intro", ["Intro"], 90, 400),
      ("고니의 테마 (타짜)", "「타짜」 주인공 고니의 테마", "장영규 고니의 테마 타짜 OST", ["고니"], 120, 400),
      ("꽃의 세계로 (타짜)", "「타짜」 — 화투판으로 들어가는 가락", "장영규 꽃의 세계로", ["꽃의 세계로"], 120, 400),
      ("화려한 유혹 (타짜)", "「타짜」 — 정 마담의 유혹", "장영규 화려한 유혹", ["화려한 유혹"], 120, 400),
      ("게임 (타짜)", "「타짜」 — 판이 시작되는 긴장", "장영규 게임 타짜", ["게임"], 120, 400),
      ("복수를 위하여 (타짜)", "「타짜」 — 마지막 판으로", "장영규 복수를 위하여", ["복수"], 90, 400),
      ("賭神 영화 음악 (1989)", "1989 「賭神」 — 고진(주윤발)이 나올 때의 노관정 음악 모음", "God of Gamblers 賭神 1989 Soundtrack", ["賭神"], 90, 400),
      ("賭俠 영화 음악 (1990)", "1990 「賭俠」(도협) — 유덕화 · 주성치가 나온 2편의 노관정 음악", "赌侠 bgm", ["赌侠"], 90, 400),
      ("賭神 2 — 고진 등장 음악 (1994)", "1994 「賭神 2」(도신 2) — 고진(주윤발)이 돌아올 때의 음악(짧은 곡)", "高進 周潤發 賭神2出場音樂", ["賭神2"], 40, 400),
      ("God of Gamblers (호위립)", "「소호강호곡」의 호위립이 다시 녹음한 「賭神」 음악", "Wai Lap Wu God of Gamblers", ["Gamblers"], 120, 400),
      ("잡념 (少年賭神 주제가)", "1996 「少年賭神」 주제가 — 여명 「雜念」", "黎明 雜念 少年賭神 主題曲", ["雜念"], 150, 400),
      ("당년정 (영웅본색 주제가)", "1986 「영웅본색」 — 장국영 「當年情」(고가휘 곡 · 황첨 글)", "張國榮 當年情 英雄本色 主題曲", ["當年情"], 180, 400),
      ("당년정 (연주)", "「영웅본색」 주제가 가락을 악기로만", "當年情 演奏曲 Topic", ["當年情"], 180, 400),
      ("분향미래일자 (영웅본색 II 주제가)", "1987 「영웅본색 II」 — 장국영 「奔向未來日子」", "張國榮 奔向未來日子 英雄本色II", ["奔向未來"], 180, 400),
      ("천취일생 (첩혈쌍웅 주제가)", "1989 「첩혈쌍웅」 — 엽천문 「淺醉一生」(노관정 곡)", "葉蒨文 淺醉一生 喋血雙雄 Official Audio", ["淺醉一生"], 150, 400),
      ("첩혈쌍웅 영화 음악 (1989)", "「첩혈쌍웅」 — 노관정의 영화 음악(하모니카 · 현악)", "The Killer 喋血雙雄 1989 Film Score", ["喋血雙雄"], 90, 400)]),
]

# 검색으로는 이름에 맞는 영상이 안 골라지는 곡 — 영상을 못박는다(12-03 곡 이름 ↔ 영상 대조)
PIN = {
    "jeongak/평조회상 — 타령 · 군악": "Y7XN3wMczVw",        # 국악방송 교과서국악(BAD 낱말 「교과서」에 걸려 검색으론 안 나옴)
    "sanjo/아리랑 (25현 가야금 독주)": "-vENm0Xr4VI",      # KBS 콘서트 문화창고
    "haegeum/비에 젖은 해금": "Rw3sFdwsWLs",               # 국립국악원 금요공감 강은일
    "haegeum/국악 명상 음악 ①": "b-cbg2dJlc0",            # 국립국악원
    "haegeum/국악 명상 음악 ②": "4vM_zGxfsgg",            # 국립국악원
    "guqin/유수(流水)": "ho5eAIQ1CXc",                     # 管平湖 - Topic
    "guqin/광릉산(廣陵散)": "O1YXu_V3mXU",                 # 管平湖 - Topic
    "guqin/평사낙안(平沙落雁)": "iUjCsOZCs08",             # 龚一 - Topic
    "guqin/매화삼농(梅花三弄)": "LmW5NrP21M0",             # 龚一 - Topic
    "samguk/삼국지 30주년 기념 영상": "x49Xu4FMNDE",       # コーエーテクモChannel
    "hyeonak/영산회상 — 상령산": "br_63nyhUVU",            # 국립국악원 토요명품공연 2015.08.15
    "hyeonak/거문고 독주 — 웃도드리": "XruOsDEhlkg",       # 국립국악원 조명하다 김소연
    "hyeonak/거문고 산조 (신쾌동류 · 김영재)": "So5ONRMn91Q",
    "hyeonak/영산회상 타령 (가야금 · 대금)": "qiS3oLgTTlw",
    "hyeonak/청성자진한잎": "hO6Z8OgqIxE",
    "pungnyu/길타령": "KxhEW8sy_eQ",                       # 정재국 - Topic(전엔 취타까지 이어진 20분 현악합주)
    "pungnyu/천년만세 (계면 · 양청도드리)": "AoREaPrTozU",
    "pungnyu/가야금 · 거문고 병주 — 청보": "v44hPKLNRf0",  # 국악방송 국악콘서트 판
    "pungnyu/해금 독주 — 아리랑 연곡": "s0NkhQ6AttA",      # 국악방송 국악무대 김영재
    "myeongsang/생황 독주 — 풍향": "G54rXbVdc_o",          # KBS국악관현악단
    "wuxia/소호강호곡 (금소합주)": "olPRWOQ8wmE",           # 96 TVB 원 OST(공식 채널에 없음 — 전엔 Remix 판)
    "orchestra/타이스의 명상곡": "nGjaXzVzZlo",            # hr-Sinfonieorchester(관현악 판)
    "jazz/테이크 파이브": "-DHuW1h1wHw",
    "jazz/블루 인 그린": "TLDflhhdPCg",
    "jazz/왈츠 포 데비": "wCINvavqFXk",
    "jazz/라운드 미드나잇": "IrAfjW5qiyo",
    "jazz/인 어 센티멘털 무드": "5AhdgAcV0KM",               # Verve(UMG) 음원
    "jazz/어텀 리브스": "CpB7-8SGlJ0",
    "jazz/원 노트 삼바": "d3uWyvo0XGs",                      # Verve Records
    "jazz/캔털루프 아일랜드": "K5-yUUE6_oo",
    "gamble/타짜 — Intro": "pKKAogAn4Nw",                  # 장영규 - Topic(오감엔터테인먼트 「타짜 OST」)
    "gamble/고니의 테마 (타짜)": "xufqLbiseGo",             # OGAM Entertainment
    "gamble/꽃의 세계로 (타짜)": "R1BaaZFlnXU",
    "gamble/화려한 유혹 (타짜)": "s1pGuTpjrD8",
    "gamble/게임 (타짜)": "vXL1D1FowF8",
    "gamble/복수를 위하여 (타짜)": "GYoyEOth5OQ",
    "gamble/賭神 영화 음악 (1989)": "vch60FMwpOI",          # 공식 채널에 없어 영화 음원을 모아 올린 비공식 채널(퍼가기 되는 것)
    "gamble/賭俠 영화 음악 (1990)": "EZsSN0npyb0",          # 공식 음원 없음 — 비공식 채널
    "gamble/賭神 2 — 고진 등장 음악 (1994)": "k5hIZfCJ9Dk",  # 공식 음원 없음 — 비공식 채널(53초)
    "gamble/God of Gamblers (호위립)": "nPw02FkWQfc",       # Wai Lap Wu - Topic(작곡가 본인 음반)
    "gamble/잡념 (少年賭神 주제가)": "2pBFcL70fB8",          # Leon Lai - Topic(Universal Music)
    "gamble/당년정 (영웅본색 주제가)": "cYo047rraQw",       # 華星唱片 Capital Artists 공식 MV
    "gamble/당년정 (연주)": "c-BmEvyS38g",                  # 演奏曲 - Topic(滾石 음원)
    "gamble/분향미래일자 (영웅본색 II 주제가)": "vAW4ACzUBEQ", # 張國榮 Leslie Cheung(Universal Music 음원)
    "gamble/천취일생 (첩혈쌍웅 주제가)": "ZT5tcmVa7zY",     # Timeless Music Hong Kong天碟(음반 「面對面」 Official Audio)
    "gamble/첩혈쌍웅 영화 음악 (1989)": "9orawhYEbDg",      # 공식 채널에 없어 영화 음악을 모아 올린 비공식 채널
}

# 곡마다 음량 배율(1 = 그대로) — 무협 테이프의 노래(가사 있는 곡)는 연주곡보다 크게 들려 조금 줄임
VOL = {"wuxia/초류향 (주제가)": .6, "wuxia/유향한 (초류향 삽입곡)": .6, "wuxia/창해일성소 (소호강호)": .6,
       "wuxia/지기금조소 (동방불패)": .6, "wuxia/도검여몽 (의천도룡기)": .6, "gamble/잡념 (少年賭神 주제가)": .6,
       "gamble/당년정 (영웅본색 주제가)": .6, "gamble/분향미래일자 (영웅본색 II 주제가)": .6, "gamble/천취일생 (첩혈쌍웅 주제가)": .6}   # 12-03 사용자: 0.75 → 0.6

# 방마다 먼저 트는 테이프(차례로 이어 틀기) — bgm.js 가 방 페이지의 <html data-bgm="…"> 를 본다
# 2026-11-29 음악 콘셉트: 바둑은 고요하고 깊게, 장기는 밝고 친근하게. 공간 소리(빗소리 · 바람 · 새 · 물)는 ambient.js 가 함께 쓴다.
#   기원(바둑방) = 거문고 · 가야금 → 고금 → 정악 · 정원(야외 바둑) = 대금 · 피리(정악) → 고금
#   사랑방(장기방) = 산조 · 민요(가야금) → 해금 → 삼국지 · 마당 · 장터(야외 장기) = 풍류 · 장구 → 산조
#   대국실 · 분석(play) = 명상 → 고금 · 강의 · 문제 · 교재(study) = 고금 → 명상
#   12-02: 바둑방에 무협 · 피아노, 장기방에 클래식(관현악 → 바로크 → 피아노), 마당 · 장터에 관현악을 더함
#   12-02: 오목방(omok.html, 전엔 바둑방 테이프를 같이 씀) = 클래식 피아노 → 바로크 → 관현악 → 고금 → 거문고
ROOMS = {"hall": ["haegeum", "jeongak", "samguk"], "baduk": ["hyeonak", "guqin", "jeongak", "wuxia", "piano", "samguk"], "baduk-garden": ["jeongak", "guqin", "wuxia", "baroque"],
         "janggi": ["sanjo", "haegeum", "orchestra", "baroque", "piano", "samguk"], "janggi-yard": ["pungnyu", "sanjo", "orchestra"], "omok": ["piano", "baroque", "orchestra", "guqin", "hyeonak"], "play": ["myeongsang", "guqin"],
         "study": ["guqin", "myeongsang"], "videos": ["haegeum"],
         # 놀이판 방(12-03, 전엔 bgm.js 의 NORI_ROOMS 에 박혀 있었음): 로비 · 치부책 / 양관 카드방(재즈 → 도박 영화) / 뒷방 화투판(풍류 → 도박 영화 → 산조)
         "nori": ["haegeum", "pungnyu"], "cardroom": ["jazz", "gamble", "haegeum", "guqin"], "hwatu": ["pungnyu", "gamble", "sanjo"],
         "other": ["jeongak", "guqin", "samguk", "sanjo", "haegeum", "piano", "baroque", "orchestra"]}


def get(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def oembed_ok_url(url):
    try:
        get("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(url), 15)
        return True
    except Exception:
        return False


def oembed_ok(vid):
    return oembed_ok_url(f"https://www.youtube.com/watch?v={vid}")


def embed_ok(vid):
    """oEmbed 200 + 영상 정보의 playableInEmbed 가 true 인가(모르면 oEmbed 만 믿음)."""
    if not oembed_ok(vid):
        return False
    try:
        html = get(f"https://www.youtube.com/watch?v={vid}&hl=ko", 20)
        m = re.search(r'"playableInEmbed":(true|false)', html)
        if m and m.group(1) == "false":
            return False
        if '"status":"UNPLAYABLE"' in html or '"status":"LOGIN_REQUIRED"' in html:
            return False
    except Exception:
        pass
    return True


def fmt_len(sec):
    h, m, s = sec // 3600, sec % 3600 // 60, sec % 60
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def pinned(vid):
    """PIN 의 영상 — 제목 · 채널(oEmbed) · 길이(영상 쪽 lengthSeconds) · 퍼가기 확인."""
    if not embed_ok(vid):
        return None
    o = json.loads(get("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(f"https://www.youtube.com/watch?v={vid}"), 15))
    sec = 0
    try:
        m = re.search(r'"lengthSeconds":"(\d+)"', get(f"https://www.youtube.com/watch?v={vid}&hl=ko", 20))
        sec = int(m.group(1)) if m else 0
    except Exception:
        pass
    owner = o.get("author_name", "")
    return {"id": vid, "title": o.get("title", ""), "channel": owner, "len": fmt_len(sec) if sec else "", "official": official(owner)}


def dur_sec(text):
    s = 0
    for x in text.split(":"):
        if x.strip().isdigit():
            s = s * 60 + int(x)
    return s


def search(query):
    html = get("https://www.youtube.com/results?search_query=" + urllib.parse.quote(query) + "&hl=ko")
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if not m:
        return []
    found = []

    def walk(o):
        if isinstance(o, dict):
            if "videoRenderer" in o:
                v = o["videoRenderer"]
                title = "".join(r.get("text", "") for r in v.get("title", {}).get("runs", []))
                length = v.get("lengthText", {}).get("simpleText", "")
                owner = "".join(r.get("text", "") for r in v.get("ownerText", {}).get("runs", []))
                found.append((v.get("videoId"), title, length, owner))
            for x in o.values():
                walk(x)
        elif isinstance(o, list):
            for x in o:
                walk(x)
    walk(json.loads(m.group(1)))
    return found


BAD = ["해설", "강의", "레슨", "배우기", "리뷰", "#shorts", "악보", "감상편", "교과서", "연습용", "친해지기", "청소년이 꼭", "Tutorial", "튜토리얼", "Synthesia", "KTV版", "伴奏"]


def official(owner):
    return any(k.lower() in owner.lower() for k in OFFICIAL)


def pick(query, must, lo, hi, used):
    cand = []
    for vid, title, length, owner in search(query)[:20]:
        if not vid or vid in used:
            continue
        if not all(w.lower() in title.lower() for w in must) or any(b in title for b in BAD):
            continue
        sec = dur_sec(length) if length else 0
        if not (lo <= sec <= hi):
            continue
        cand.append((0 if official(owner) else 1, vid, title, length, owner))
    cand.sort(key=lambda c: c[0])
    for rank, vid, title, length, owner in cand[:6]:
        if embed_ok(vid):
            return {"id": vid, "title": title, "channel": owner, "len": length, "official": rank == 0}
        time.sleep(.4)
    return None


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    args = set(sys.argv[1:])
    old = {}
    if os.path.exists(FOUND):
        with open(FOUND, encoding="utf-8") as f:
            old = json.load(f)
    if "--check" in args:
        bad = [k for k, v in old.items() if v and not embed_ok(v["id"])]
        for k in bad:
            print("퍼가기 안 됨:", k, old[k]["id"])
            old[k] = None
        print(f"확인 {len(old)}개 · 막힘 {len(bad)}개")
    elif "--list" in args:
        for key, name, _, songs in TAPES:
            print(f"[{key}] {name}")
            for title, *_ in songs:
                v = old.get(f"{key}/{title}")
                print(f"  {'○' if v and v['official'] else '△' if v else '×'} {title}  ←  {v['title'] if v else '-'}  |  {v['channel'] if v else ''} {v['len'] if v else ''}")
        return
    elif "--offline" not in args:
        used = {v["id"] for v in old.values() if v}
        for key, _, _, songs in TAPES:
            for title, _, q, must, lo, hi in songs:
                k = f"{key}/{title}"
                pin = PIN.get(k)
                if old.get(k) and "--all" not in args and (not pin or old[k]["id"] == pin):
                    continue
                try:
                    v = pinned(pin) if pin else pick(q, must, lo, hi, used)
                except Exception as e:
                    print("검색 실패:", k, e)
                    v = None
                old[k] = v
                if v:
                    used.add(v["id"])
                with open(FOUND, "w", encoding="utf-8") as f:
                    json.dump(old, f, ensure_ascii=False, indent=1)
                print(("○ " if v else "× ") + k, (v or {}).get("channel", ""), (v or {}).get("len", ""))
                time.sleep(.8)
    keys = {f"{key}/{t[0]}" for key, _, _, songs in TAPES for t in songs}
    old = {k: v for k, v in old.items() if k in keys}   # 이름을 바꾸거나 뺀 곡의 옛 칸은 지움
    for v in old.values():
        if v:
            v["official"] = official(v["channel"])   # OFFICIAL 을 고치면 --offline 으로도 다시 매김
    with open(FOUND, "w", encoding="utf-8") as f:
        json.dump(old, f, ensure_ascii=False, indent=1)

    tapes = []
    for key, name, about, songs in TAPES:
        out = []
        for title, note, *_ in songs:
            v = old.get(f"{key}/{title}")
            if v:
                song = {"title": title, "note": note, "video": v}
                if f"{key}/{title}" in VOL:
                    song["vol"] = VOL[f"{key}/{title}"]
                out.append(song)
        tapes.append({"key": key, "name": name, "about": about, "songs": out})
    data = {"made": time.strftime("%Y-%m-%d"), "tapes": tapes, "rooms": ROOMS,
            "src": "유튜브 공개 영상(퍼가기 허용 확인) — 국립국악원 등 공식 채널을 먼저 골랐고, 채널 이름은 곡마다 적었습니다."}
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* 배경 음악 곡 목록 — tools/find_bgm.py 가 만든다(손으로 고치지 말 것). */\n")
        f.write("window.BJ_BGM = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    n = sum(len(t["songs"]) for t in tapes)
    print(f"bgm_data.js — 테이프 {len(tapes)}개 · {n}곡")


if __name__ == "__main__":
    main()
