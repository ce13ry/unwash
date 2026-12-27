/**
 * Corrections to the example words that the preview takes from CC-CEDICT.
 * Written and checked by an AI agent on 2026-12-27. Entries are
 * `word|meaning` or, where the everyday reading is not the dictionary's first
 * one or the dictionary lacks the word, `word|numbered Pinyin|meaning`.
 */
const parse = (list: string) =>
  list
    .trim()
    .split(/[;\n]/u)
    .map((entry) => {
      const parts = entry.split('|');
      const text = parts[0];
      const gloss = parts.at(-1);
      if (!text || !gloss || parts.length < 2 || parts.length > 3)
        throw new Error('Invalid word entry: ' + entry);
      return {
        text,
        gloss,
        tones: parts.length === 3 ? parts[1]!.split(' ') : undefined,
      };
    });

/** Readings to teach where the dictionary order suggested a rarer one. */
export const primaryReadings = new Map(
  `
吧 ba5;喝 he1;呢 ne5;子 zi3;啊 a5;累 lei4;长 chang2;调 tiao2;处 chu4;角 jiao3;结 jie2;脏 zang1;弹 tan2;肚 du4;禁 jin4
拾 shi2;与 yu3;嗽 sou4;萄 tao2;朝 chao2;率 lü4;载 zai4;糊 hu2;稼 jia4;粘 zhan1;嘛 ma5;埋 mai2;铺 pu1;刹 sha1;便 bian4
`
    .trim()
    .split(/[;\n]/u)
    .map((entry) => entry.split(' ') as [string, string]),
);

/** Everyday spoken words, shown before the dictionary's more formal ones. */
export const everydayWords = parse(`
可爱|cute;爱好|hobby;爱人|spouse;八月|August;八点|ba1 dian3|eight o’clock;好吧|hao3 ba5|okay then;走吧|zou3 ba5|let’s go
来吧|lai2 ba5|come on;是吧|shi4 ba5|right?;白色|white;白天|daytime;明白|ming2 bai5|understand;白菜|Chinese cabbage
一百|yi4 bai3|one hundred;百货|department-store goods;上班|go to work;下班|get off work;加班|work overtime;一半|half
半天|half a day;半年|half a year;半夜|middle of the night;面包|bread;书包|school bag;钱包|wallet
包子|steamed stuffed bun;杯子|cup, glass;茶杯|teacup;水杯|water glass;一杯|yi4 bei1|a cup of;本子|notebook
本来|originally;书本|books;日本|Japan;方便|convenient;随便|casual, as you like;便宜|pian2 yi5|cheap;生病|get sick
看病|see a doctor;病人|patient;毛病|mao2 bing4|problem, fault;菜单|menu;蔬菜|vegetables;做菜|cook dishes;点菜|order food
喝茶|drink tea;茶叶|tea leaves;奶茶|milk tea;绿茶|green tea;常常|often;非常|very;经常|often;平常|usually;唱歌|sing
超市|supermarket;超过|go over, exceed;穿衣|get dressed;穿上|put on;起床|get up;床上|chuang2 shang5|on the bed
床单|bed sheet;打电话|make a phone call;打开|open, turn on;打球|play ball;打车|take a taxi;大家|everyone;大学|university
大小|size;长大|zhang3 da4|grow up;鸡蛋|egg;蛋糕|cake;知道|know;味道|wei4 dao5|taste;街道|street;觉得|jue2 de5|think, feel
得到|get;得分|score;弟弟|younger brother;兄弟|xiong1 di4|brothers;第一|first;第二|second;第三|di4 san1|third
一点|yi4 dian3|a little;几点|what time;点心|dian3 xin5|dim sum, snack;快点|hurry up;电话|telephone;电视|TV;电影|movie
电脑|computer;东西|dong1 xi5|thing;东边|dong1 bian5|east side;东方|the East;都是|dou1 shi4|are all;全都|all
读书|study, read;阅读|reading;对不起|sorry;对面|across from;不对|bu2 dui4|wrong;二月|February;二十|twenty;房子|house
房间|room;厨房|kitchen;飞机|airplane;飞行|flight;分钟|minute;十分|very;分开|separate;衣服|yi1 fu5|clothes
舒服|shu1 fu5|comfortable;服务员|waiter, attendant;高兴|happy;高中|gao1 zhong1|high school;身高|height
哥哥|older brother;大哥|oldest brother;歌曲|song;送给|give to;交给|hand to;工作|work, job;工人|worker;工厂|factory
打工|work a part-time job;小狗|puppy;热狗|hot dog;关门|close the door;关系|guan1 xi5|relationship
没关系|mei2 guan1 xi5|it’s okay;太贵|tai4 gui4|too expensive;国家|country;中国|China;美国|the United States
出国|go abroad;水果|fruit;苹果|apple;如果|if;果汁|fruit juice;还有|and also;还是|or, still;还好|not bad;孩子|child;小孩|child
女孩|girl;男孩|boy;汉语|Chinese language;汉字|Chinese character;好吃|hao3 chi1|tasty;好看|good-looking;你好|hello
几号|which date, what number;号码|number;喝水|he1 shui3|drink water;喝酒|drink alcohol;好喝|good to drink;和平|peace
你和我|ni3 he2 wo3|you and me;很好|hen3 hao3|very good;很多|hen3 duo1|a lot;很大|hen3 da4|very big
时候|shi2 hou5|time, moment;有时候|sometimes;说话|speak;普通话|Mandarin;喜欢|xi3 huan5|like;欢迎|welcome;欢乐|joyful
开会|have a meeting;机会|chance;不会|bu2 hui4|cannot, will not;火车|train;着火|catch fire;火锅|hot pot;手机|cell phone
鸡肉|chicken meat;炸鸡|zha2 ji1|fried chicken;几个|how many, a few;几天|a few days;时间|time;中间|middle;再见|goodbye
看见|see;见面|meet;一件|yi2 jian4|one (item);条件|condition;邮件|mail, email;叫做|be called;名叫|be named
姐姐|older sister;小姐|miss;姐妹|sisters;九月|September;感觉|feeling;睡觉|sleep;看书|read a book;可以|can, may;可是|but
可能|maybe;客人|guest;请客|treat someone;客厅|living room;上课|go to class;下课|finish class;课本|textbook
课文|lesson text;一块|yi2 kuai4|one piece, one yuan;回来|come back;进来|come in;出来|come out;起来|qi3 lai5|get up
老师|teacher;老人|old person;老板|boss;老家|hometown;很冷|hen3 leng3|very cold;冷水|cold water;寒冷|cold, freezing
漂亮|piao4 liang5|pretty;月亮|yue4 liang5|moon;明亮|bright;零钱|small change;零食|snacks;六月|June;星期六|Saturday
买卖|mai3 mai4|buying and selling;外卖|takeout;卖菜|mai4 cai4|sell vegetables;帮忙|help;很忙|hen3 mang2|very busy
忙碌|busy;熊猫|panda;小猫|kitten;什么|what;怎么|how;这么|so, this;那么|so, then;没有|not have;没事|it’s nothing
还没|hai2 mei2|not yet;妹妹|younger sister;我们|we;你们|you (plural);他们|they;人们|people;米饭|cooked rice;玉米|corn
大米|rice;名字|name;有名|famous;名人|famous person;明天|tomorrow;明年|next year;奶奶|grandma (father’s side);牛奶|milk
男人|man;男生|boy, male student;男朋友|boyfriend;大脑|brain;头脑|mind;你呢|ni3 ne5|and you?
人呢|ren2 ne5|where did they go?;不能|cannot;能力|ability;今年|this year;去年|last year;新年|New Year
您好|nin2 hao3|hello (polite);您贵姓|nin2 gui4 xing4|may I ask your surname?;牛肉|beef;女儿|daughter;女人|woman
女生|girl, female student;朋友|friend;女朋友|girlfriend;小朋友|child, kid;七月|July;星期|week;日期|date;学期|semester
假期|jia4 qi1|vacation;一起|together;天气|weather;生气|angry;客气|ke4 qi5|polite;空气|air;一千|yi4 qian1|one thousand
千万|ten million;热水|hot water;热闹|re4 nao5|lively;炎热|very hot;认识|ren4 shi5|know (someone);认为|think, believe
认真|serious, careful;生日|birthday;日子|days, life;三月|March;商店|shop;商场|shopping mall;商人|businessperson
谁的|shei2 de5|whose;是谁|shi4 shei2|who is it;学生|student;医生|doctor;厨师|cook, chef;律师|lawyer;十月|October;小时|hour
平时|usually;知识|zhi1 shi5|knowledge;常识|common sense;护士|nurse;女士|lady, Ms.;博士|PhD, doctor;巴士|bus;城市|city
市场|market;事情|matter, thing;故事|gu4 shi5|story;同事|coworker;视频|video;重视|value, take seriously;洗手|wash hands
左手|left hand;书店|bookstore;开水|boiled water;小说|novel;听说|I heard that;公司|company;司机|driver;四月|April
四季|four seasons;几岁|how old (to a child);岁数|sui4 shu5|age;它们|they (things or animals);她们|they (women)
太太|Mrs., wife;太阳|sun;太大|tai4 da4|too big;问题|question, problem;题目|topic, question;好听|nice to listen to
听见|hear;同学|classmate;同意|agree;外面|outside;国外|abroad;好玩|hao3 wan2|fun;玩具|toy;喂饭|wei4 fan4|feed (a child)
喂猫|wei4 mao1|feed the cat;中文|Chinese language;英文|English language;文化|culture;请问|excuse me, may I ask
五月|May;中午|noon;上午|morning;下午|afternoon;午饭|lunch;西瓜|watermelon;西边|xi1 bian5|west side;西方|the West
休息|xiu1 xi5|rest;消息|xiao1 xi5|news, message;信息|information;学习|study;练习|practice;习惯|habit;联系|contact
系统|system;先生|xian1 sheng5|Mr., sir;首先|first of all;现在|now;发现|discover;想要|want;想家|be homesick
理想|ideal, dream;小心|be careful;学校|school;校园|campus;校长|principal;有些|some;这些|these;那些|those
写字|write characters;写信|write a letter;谢谢|thank you;感谢|thank, be grateful;新闻|news;星星|xing1 xing5|star
明星|celebrity;兴趣|interest;退休|retire;下雪|snow;滑雪|ski;雪人|snowman;雪白|snow-white;这样|like this;怎么样|how is it?
一样|same;样子|appearance;不要|bu2 yao4|don’t;重要|important;需要|need;也是|ye3 shi4|also is;也许|perhaps;大衣|overcoat
毛衣|sweater;洗衣机|washing machine;医院|hospital;适宜|suitable;所以|so, therefore;以后|after, later;以前|before;椅子|chair
影子|shadow;下雨|rain;雨伞|umbrella;英语|English language;美元|US dollar;一元|yi4 yuan2|one yuan;电影院|movie theater
学院|college;再次|once more;早上|zao3 shang5|morning;早饭|breakfast;早安|good morning;怎样|how;找到|find;寻找|look for
找钱|give change;真的|really;真正|true, real;正在|in the middle of doing;正好|just right;只有|only;只是|just, only
闹钟|alarm clock;住院|be hospitalized;住在|zhu4 zai4|live in;桌子|table;书桌|desk;子女|sons and daughters;儿子|son
王子|prince;租房|rent a home;出租车|taxi;房租|rent;昨天|yesterday;昨晚|last night;作业|homework;作文|essay;做饭|cook a meal
好啊|hao3 a5|sure!;是啊|shi4 a5|yes, that’s right;谁啊|shei2 a5|who is it?;帮助|help;准备|prepare;设备|equipment
比较|compare, fairly;比赛|match, competition;铅笔|pencil;毛笔|brush pen;笔记|notes;手表|wristwatch;表示|express, show
表演|perform;别人|other people;别的|other;特别|special;进步|improve, progress;跑步|run, jog;散步|take a walk;机场|airport
广场|public square;生词|new word;词典|dictionary;不错|bu2 cuo4|not bad, pretty good;错误|mistake;但是|but;不但|not only
饭店|restaurant, hotel;酒店|hotel;懂得|understand;懂事|sensible (child);运动|exercise, sports;动物|animal;活动|activity
咖啡|coffee;咖啡馆|café;丈夫|zhang4 fu5|husband;大夫|dai4 fu5|doctor;夫妻|husband and wife;告诉|gao4 su5|tell;报告|report
广告|advertisement;跟着|follow;饭馆|restaurant;图书馆|library;过年|celebrate the New Year;过去|the past;经过|pass by
黑色|black;黑板|blackboard;红色|red;红包|red envelope;红茶|black tea;花园|garden;花钱|spend money;开花|bloom;画画|draw
画家|painter;坏人|bad person;坏了|huai4 le5|broken, gone bad;自己|oneself;记得|ji4 de5|remember;忘记|forget
记者|reporter;交通|traffic;交朋友|make friends;教室|classroom;教育|education;介绍|introduce;近来|lately;最近|recently
附近|nearby;已经|already;眼睛|yan3 jing5|eye;白酒|Chinese liquor;啤酒|beer;考试|exam, take an exam;考虑|think over
高考|college entrance exam;裤子|pants;短裤|shorts;牛仔裤|jeans;快乐|happy;快餐|fast food;篮球|basketball;篮子|basket
音乐|yin1 yue4|music;很累|hen3 lei4|very tired;劳累|tired from work;离开|leave;离婚|divorce;留下|stay, leave behind
留学|study abroad;留言|leave a message;楼上|upstairs;楼下|downstairs;大楼|tall building;旅行|travel;旅游|travel for fun
旅客|traveler;旅馆|hotel;绿色|green;慢慢|slowly;慢走|take care (said to a guest);拿出|take out;拿走|take away
拿手|be good at;小鸟|little bird;旁边|pang2 bian1|beside;跑道|running track, runway;妻子|qi1 zi5|wife;心情|mood
热情|warm, friendly;爱情|love;晴天|sunny day;足球|soccer;地球|the Earth;气球|balloon;然后|then;虽然|although;当然|of course
让步|give in;让开|make way;猪肉|pork;羊肉|lamb;颜色|yan2 se4|color;绿豆|mung bean;身体|body, health
身上|shen1 shang5|on one’s body;开始|begin;试试|shi4 shi5|give it a try;口试|oral exam;办公室|office;室内|indoors
舒适|comfortable;意思|yi4 si5|meaning;思想|thought;送礼|give a gift;虽说|although;厕所|restroom;所有|all;头疼|headache
心疼|love dearly, feel sorry for;疼痛|pain;踢球|ti1 qiu2|kick a ball;踢足球|ti1 zu2 qiu2|play soccer;体育|sports
体重|body weight;跳舞|dance;跳高|high jump;心跳|heartbeat;头发|tou2 fa5|hair;头痛|headache;完成|complete;完全|completely
一万|yi2 wan4|ten thousand;万一|just in case;上网|go online;网站|website;网友|online friend;忘不了|cannot forget
希望|hope;看望|visit;失望|disappointed;因为|because;为什么|why;为了|for, in order to;座位|seat;单位|workplace, unit
各位|everyone (polite);舞台|stage;舞会|dance party;洗澡|take a bath or shower;洗碗|wash dishes;笑话|xiao4 hua5|joke
可笑|funny;好笑|funny;姓名|full name;贵姓|your surname? (polite);脸色|look on one’s face;眼镜|glasses;眼泪|tears
吃药|take medicine;药店|pharmacy;中药|Chinese medicine;爷爷|grandpa (father’s side)
大爷|da4 ye5|elderly man (polite);愿意|be willing;满意|satisfied;原因|reason;因此|therefore;阴天|cloudy day;阴影|shadow
游泳|swim;游泳池|swimming pool;游戏|game;游客|tourist;金鱼|goldfish;钓鱼|go fishing;很远|hen3 yuan3|very far;永远|forever
远处|yuan3 chu4|distant place;运气|yun4 qi5|luck;很长|hen3 chang2|very long;长城|the Great Wall;长期|long-term
长江|Yangtze River;周末|weekend;周围|surroundings;上周|last week;看着|kan4 zhe5|looking at;等着|deng3 zhe5|waiting
准时|on time;标准|standard;自然|nature, natural;自由|freedom;自行车|bicycle;不足|not enough;最后|last, finally
最好|had better, best;阿姨|aunt, auntie;阿哥|older brother;矮小|short and small;高矮|gao1 ai3|height;安全|safe
安静|quiet;平安|safe and sound;一把|yi4 ba3|a handful, one (with handle);把手|ba3 shou5|handle;把握|grasp, certainty
一般|usual, ordinary;搬家|move house;搬走|move away;木板|wooden board;地板|floor;办法|way, method;办事|handle business
吃饱|chi1 bao3|be full;报纸|newspaper;报名|sign up;北京|Beijing;北方|the north;北边|bei3 bian1|north side;被子|quilt
被动|passive;必须|must;不必|no need;必要|necessary;变化|change;改变|change;变成|turn into;一遍|yi2 bian4|once through
普遍|common, widespread;宾馆|hotel;冰箱|refrigerator;冰水|ice water;刚才|just now;人才|talented person;才能|ability
参加|join, take part;参观|visit (a place);小草|xiao3 cao3|little grass;草地|lawn;花草|flowers and plants
一层|yi4 ceng2|one layer or floor;楼层|floor of a building;检查|check;查看|look over;差不多|almost;差点|almost, nearly
很差|hen3 cha4|very poor;品尝|taste, sample;尝试|try;衬衫|shirt;衬衣|shirt;成为|become;成功|succeed;成绩|grades, result
迟到|be late;坚持|keep at it;支持|support;保持|keep, maintain;当初|at the start;初中|middle school
初一|chu1 yi1|first day of a lunar month;除了|chu2 le5|except, besides;除夕|Lunar New Year’s Eve
清楚|qing1 chu5|clear;到处|everywhere;好处|hao3 chu4|benefit;用处|use;坏处|harm, downside;坐船|zuo4 chuan2|take a boat
小船|small boat;船长|captain;春天|spring (season);春节|Spring Festival;青春|youth;聪明|cong1 ming5|smart;回答|answer
答案|answer;答应|da1 ying5|agree, promise;带来|bring;带走|take away;皮带|leather belt;担心|worry;承担|take on;简单|simple
单身|single, unmarried;当时|dang1 shi2|at that time;应当|should;电灯|electric light;开灯|turn on the light
路灯|streetlight;红绿灯|traffic light;字典|dictionary;古典|classical;调整|adjust;调节|adjust, regulate;协调|coordinate
空调|air conditioner;一定|definitely;决定|decide;丢失|lose;丢人|lose face;丢掉|throw away, lose;冬天|winter
冬季|winter season;长短|length;短信|text message;阶段|stage;一段|yi2 duan4|a section, a period;锻炼|exercise, work out
花朵|flower;云朵|cloud;耳朵|er3 duo5|ear;饿死|starve;饥饿|hunger;而且|and also;耳机|earphones;发生|happen;出发|set out
方法|method;法律|law;地方|di4 fang5|place;方向|direction;放假|have a holiday;放学|school lets out;放心|not worry
刮风|be windy;大风|strong wind;风景|scenery;信封|envelope;一封|yi4 feng1|one (letter);复习|review;重复|repeat
复印|photocopy;应该|should;大概|probably;感冒|catch a cold;感到|feel;干净|gan1 jing4|clean;饼干|cookie, cracker
干杯|cheers;刚刚|just now;刚好|just right;年糕|New Year cake;糕点|pastries;根本|at all, basic;树根|tree root
一根|yi4 gen1|one (long thin thing);更加|even more;更好|geng4 hao3|better;故意|on purpose;故乡|hometown
照顾|zhao4 gu5|take care of;顾客|customer;瓜子|melon seeds;黄瓜|cucumber;刮脸|shave;奇怪|strange;难怪|no wonder
怪物|monster;不惯|bu2 guan4|not used to;上海|Shanghai;海边|seaside;大海|the sea;害怕|be afraid
厉害|li4 hai5|impressive, severe;合适|suitable;合作|work together;适合|suit, fit;河边|riverside;黄河|Yellow River
几乎|almost;似乎|seemingly;保护|protect;护照|passport;爱护|take good care of;环境|environment
环保|environmental protection;换钱|exchange money;交换|exchange;换衣服|huan4 yi1 fu5|change clothes;黄色|yellow
黄金|gold;结婚|get married;婚礼|wedding;生活|life;或者|or;或许|perhaps;激动|excited, moved;高级|high-level
年级|grade in school;积极|active, positive;极了|ji2 le5|extremely;着急|anxious, worried;急忙|in a hurry;季节|season
增加|increase;加油|go for it! add fuel;假如|if;真假|true or false;坚强|strong (person);简直|simply;健康|health, healthy
健身|work out;讲话|give a talk;讲课|teach a class;听讲|listen to a lecture;香蕉|banana;角度|angle;角落|corner
三角|triangle;一角|yi4 jiao3|one corner, ten cents;饺子|dumplings;水饺|boiled dumplings;饺子馆|dumpling restaurant
脚步|footstep;手脚|hands and feet;脚下|underfoot;比较大|bi3 jiao4 da4|fairly big
接电话|jie1 dian4 hua4|answer the phone;直接|direct;接受|accept;逛街|go shopping;街上|jie1 shang5|on the street
节日|holiday;节目|TV or stage program;结束|end;结果|jie2 guo3|result;解决|solve;了解|understand;世界|world;边界|border
借钱|borrow money;借书|jie4 shu1|borrow a book;借口|excuse;公斤|kilogram;一斤|yi4 jin1|half a kilogram
洗干净|xi3 gan1 jing4|wash clean;平静|calm;冷静|calm;很久|hen3 jiu3|a long time;多久|how long;好久|a long time
旧书|used book;新旧|xin1 jiu4|new and old;邻居|lin2 ju1|neighbor;居住|live, reside;句子|sentence
一句|yi2 ju4|one sentence;根据|according to;数据|data;解答|answer, explain;银行卡|bank card;信用卡|credit card;卡片|card
口渴|thirsty;渴望|long for;一刻|yi2 ke4|a quarter hour, a moment;刻苦|hardworking;时刻|moment;空中|in the air;天空|sky
空间|space;哭声|sound of crying;大哭|cry loudly;筷子|chopsticks;碗筷|bowls and chopsticks;矿泉水|mineral water
煤矿|coal mine;矿工|miner;蓝色|blue;蓝天|blue sky;礼物|gift;礼貌|polite, manners;理解|understand;经理|manager;努力|work hard
力气|li4 qi5|physical strength;历史|history;经历|experience;日历|calendar;洗脸|wash one’s face;丢脸|lose face;教练|coach
凉快|liang2 kuai5|pleasantly cool;凉水|cold water;凉鞋|sandals;一辆|yi2 liang4|one (vehicle);车辆|vehicles;聊天|chat
无聊|bored, boring;闲聊|chat;饮料|drink, beverage;资料|materials, information;材料|material
凌晨|early hours before dawn;骑马|ride a horse;马上|right away;马路|road;密码|password;满足|satisfy;充满|be full of
毛巾|towel;羽毛|feather;冒险|take a risk;期末|end of term;目的|mu4 di4|purpose;目标|goal;目前|at present;南方|the south
南边|nan2 bian1|south side;西南|southwest;困难|difficulty, difficult;难过|sad;难看|ugly;难受|feel unwell
爬山|climb a mountain;爬上|climb up;恐怕|I’m afraid that;可怕|scary;拍照|take a photo;拍手|clap;盘子|plate;光盘|disc
胖子|fat person;长胖|zhang3 pang4|gain weight;照片|photo;图片|picture;名片|business card;水平|level;平等|equal;瓶子|bottle
花瓶|vase;水瓶|shui3 ping2|water bottle;其他|other;其实|actually;其中|among them;好奇|curious;骑车|ride a bike;骑手|rider
年轻|young;轻松|relaxed, easy;清晨|early morning;秋天|autumn;秋季|autumn season;要求|request, requirement;请求|request
地区|region;小区|housing complex;区别|difference;有趣|interesting, fun;乐趣|fun, pleasure;全部|all;全家|the whole family
温泉|hot spring;泉水|spring water;裙子|skirt;连衣裙|dress;短裙|duan3 qun2|short skirt;容易|rong2 yi4|easy;内容|content
笑容|smile;如何|how;比如|for example;球赛|ball game;伞兵|paratrooper;打扫|clean;扫地|sweep the floor;沙发|sofa;沙子|sand
沙漠|desert;山上|shan1 shang5|on the mountain;山水|landscape;长衫|long gown;发烧|have a fever;烧烤|barbecue
烧水|boil water;勺子|spoon;声音|sound, voice;大声|loudly;声调|tone (of a word);实现|achieve, come true;实在|really
史书|history book;世纪|century;适应|get used to;收到|receive;收拾|shou1 shi5|tidy up;收入|income;受伤|get hurt
感受|feel, feeling;瘦小|thin and small;瘦肉|lean meat;瘦子|thin person;叔叔|shu1 shu5|uncle
大叔|uncle, middle-aged man;一束|yi2 shu4|a bunch;大树|da4 shu4|big tree;树木|trees;树叶|tree leaves;数学|math
数字|number;人数|number of people;刷牙|brush one’s teeth;刷子|brush;刷卡|pay by card;双手|both hands
一双|yi4 shuang1|a pair;双方|both sides;打算|plan to;计算|calculate;算了|suan4 le5|forget it;白糖|white sugar;糖果|candy
口香糖|chewing gum;特点|characteristic;楼梯|stairs;电梯|elevator;梯子|ladder;提高|improve, raise;提前|ahead of time
提出|put forward;甜点|dessert;甜品|dessert;香甜|fragrant and sweet;挺好|ting3 hao3|pretty good;突然|suddenly
突出|outstanding;地图|map;图书|books;大腿|thigh;火腿|ham;小腿|calf;饭碗|rice bowl, job;一碗|yi4 wan3|a bowl of
卫生|hygiene, clean;卫生间|bathroom;闻到|smell;屋子|room;房屋|house;屋里|wu1 li3|in the room;服务|serve, service;任务|task
家务|housework;食物|food;购物|shopping;看戏|watch a play;戏剧|drama;夏天|summer;夏季|summer season;新鲜|fresh;海鲜|seafood
鲜花|fresh flowers;互相|each other;相信|believe;相同|the same;香水|perfume;香肠|sausage;箱子|box, suitcase;信箱|mailbox
影响|influence, affect;响起|ring out;好像|seem, like;画像|portrait;鞋子|shoes;皮鞋|leather shoes;拖鞋|slippers
鞋店|xie2 dian4|shoe store;开心|happy;关心|care about;中心|center;微信|WeChat;信心|confidence;狗熊|black bear
小熊|xiao3 xiong2|little bear;胡须|beard;无须|no need;选择|choose, choice;选手|contestant;牙膏|toothpaste;牙齿|tooth
语言|language;发言|give a speech;演出|performance;演员|actor;导演|film director;山羊|goat;小羊|xiao3 yang2|lamb
阳光|sunlight;夕阳|setting sun;养狗|yang3 gou3|have a dog;营养|nutrition;休养|recuperate;毕业|graduate;职业|occupation
网页|web page;一页|yi2 ye4|one page;姨妈|aunt (mother’s sister);小姨|mother’s youngest sister;会议|meeting
建议|suggest, suggestion;交易|deal, trade;不易|not easy;饮食|food and drink;饮用水|drinking water
迎接|go to meet, greet;使用|use;有用|useful;不用|bu2 yong4|no need;作用|effect, role;邮票|stamp;邮局|post office
又是|you4 shi4|again;对于|regarding;关于|about;由于|because of;羽毛球|badminton;羽绒服|down jacket;遇到|run into, meet
遇见|meet;公园|park;动物园|zoo;幼儿园|kindergarten;人员|staff;职员|office worker;愿望|wish;越来越|more and more
越过|cross, go over;咱们|zan2 men5|we (you and I);咱俩|the two of us;脏水|dirty water;弄脏|make dirty
很脏|hen3 zang1|very dirty;脏衣服|zang1 yi1 fu5|dirty clothes;泡澡|soak in a bath;选择题|multiple-choice question
展览|exhibition;发展|develop;开展|launch, carry out;一张|yi4 zhang1|one (sheet, table, ticket);紧张|nervous;张开|open
按照|according to;学者|scholar;读者|reader;一直|all along, straight;直线|straight line;纸巾|tissue
一张纸|yi4 zhang1 zhi3|a sheet of paper;终于|finally;始终|from start to finish;最终|in the end;这种|this kind
各种|all kinds;种类|kind, type;重量|weight;严重|serious;主要|main;主意|zhu3 yi5|idea;主人|host, owner;注意|pay attention
关注|follow, pay attention to;总是|always;总统|president (of a country);嘴巴|zui3 ba5|mouth;嘴里|in one’s mouth
张嘴|open one’s mouth;按时|on time;按下|an4 xia4|press down;方案|plan;骄傲|proud;尾巴|wei3 ba5|tail;下巴|xia4 ba5|chin
失败|fail;打败|defeat;棒球|baseball;很棒|hen3 bang4|great;棒子|stick;保证|guarantee;抱歉|sorry;拥抱|hug;抱怨|complain
后背|back (of the body);背包|bei1 bao1|backpack;背景|background;两倍|twice as much;加倍|double;一倍|yi2 bei4|double
笨蛋|fool;笨重|heavy, clumsy;鼻子|nose;鼻炎|nasal inflammation;毕业生|graduate;毕竟|after all;商标|trademark;月饼|mooncake
烧饼|sesame flatbread;并且|and also;广播|broadcast;直播|live stream;播放|play (audio or video);博物馆|museum;博客|blog
胳膊|ge1 bo5|arm;部分|bu4 fen5|part;部门|department;擦桌子|ca1 zhuo1 zi5|wipe the table;擦干|ca1 gan1|wipe dry
猜对|cai1 dui4|guess right;猜测|guess;彩色|colorful;彩虹|rainbow;精彩|wonderful;餐厅|restaurant;午餐|lunch;晚餐|dinner
操场|sports field;体操|gymnastics;做操|do exercises;公厕|public toilet;警察|police officer;观察|observe;产品|product
生产|produce;早晨|zao3 chen2|early morning;晨跑|chen2 pao3|morning run;诚实|honest;真诚|sincere;乘客|passenger
乘坐|ride, take;过程|process;课程|course;基础|foundation, basics;窗户|chuang1 hu5|window;窗口|window, counter;吹牛|brag
吹风机|hair dryer;此外|in addition;粗心|careless;农村|countryside;村子|village;存钱|save money;保存|save, keep;存在|exist
到达|arrive;表达|express;等待|wait;招待|zhao1 dai4|entertain (guests);对待|treat;袋子|bag;口袋|pocket;塑料袋|plastic bag
戴上|put on (hat, glasses);穿戴|what one wears;弹琴|tan2 qin2|play the piano;弹钢琴|tan2 gang1 qin2|play the piano
弹性|flexibility, stretch;弹奏|play (an instrument);刀子|knife;剪刀|scissors;刀叉|dao1 cha1|knife and fork
导游|tour guide;指导|guide, coach;摔倒|fall down;倒下|fall over;登山|climb mountains;登机|board a plane;登录|log in
降低|lower, reduce;高低|height, high and low;低头|lower one’s head;到底|after all, on earth;年底|end of the year
快递|express delivery;递给|hand to;掉下|fall down;吃掉|eat up;忘掉|forget;订票|book a ticket;预订|reserve;订单|order
堵车|traffic jam;堵住|block;肚子|du4 zi5|belly;拉肚子|la1 du4 zi5|have diarrhea;肚皮|belly;温度|temperature;速度|speed
态度|tai4 du5|attitude;打断|interrupt;判断|judge;不断|continuously;排队|line up;球队|sports team;队员|team member
一顿|yi2 dun4|one (meal);偶尔|occasionally;翻译|translate, translator;翻开|open (a book)
麻烦|ma2 fan5|trouble, bother;烦恼|worry;烦人|annoying;相反|opposite;反对|oppose;反正|anyway;免费|free of charge
学费|tuition;浪费|waste;一份|yi2 fen4|one portion;身份|identity;月份|month;兴奋|excited;勤奋|hardworking
丰富|rich, plentiful;丰收|good harvest;是否|whether or not;否则|otherwise;皮肤|skin;符合|match, meet;符号|symbol
一幅|yi4 fu2|one (picture);幸福|happiness, happy;福气|fu2 qi5|good fortune;父亲|fu4 qin1|father;父母|parents;付钱|pay
付款|pay;负责|be in charge of;师傅|shi1 fu5|driver, skilled worker (polite);富人|rich person;财富|wealth;改正|correct
赶快|quickly;赶紧|hurry;赶上|catch up with;勇敢|brave;不敢|bu4 gan3|not dare;钢琴|piano;钢笔|fountain pen
药膏|medicated ointment;价格|price;表格|form, table;严格|strict;各自|each;各国|all countries
功夫|gong1 fu5|kung fu, effort;用功|study hard;功能|function;提供|provide;供应|supply;购买|buy;网购|shop online
足够|enough;不够|not enough;能够|be able to;估计|estimate, guess;姑姑|aunt (father’s sister)
姑娘|gu1 niang5|girl, young woman;鼓励|encourage;鼓掌|clap, applaud;打鼓|beat a drum, feel nervous
挂号|register (at a hospital);挂上|gua4 shang5|hang up;观众|audience;观点|point of view;管理|manage;不管|no matter
水管|water pipe;光线|light;月光|moonlight;时光|time, days;广东|Guangdong;闲逛|stroll around;逛逛|look around
规定|rule, regulation;规律|pattern, regular;咳嗽|ke2 sou5|cough;寒假|winter vacation;喊叫|shout
大喊|da4 han3|shout loudly;出汗|sweat;汗水|sweat;航班|flight;航空|aviation;任何|any;盒子|box;饭盒|lunch box;盒饭|boxed meal
祝贺|congratulate;贺卡|greeting card;贺年|wish a happy New Year;厚度|thickness;深厚|deep, profound;呼吸|breathe
打招呼|da3 zhao1 hu5|say hello;忽然|suddenly;忽视|ignore;老虎|tiger;马虎|ma3 hu5|careless;互联网|internet;客户|client
账户|account;户外|outdoors;计划|plan;怀疑|suspect, doubt;怀孕|be pregnant;关怀|show care for;后悔|regret;悔改|repent
小伙子|xiao3 huo3 zi5|young man;伙伴|companion;货物|goods;售货员|shop assistant;获得|obtain;收获|gain, harvest
获奖|win a prize;垃圾|garbage;垃圾桶|trash can;积累|accumulate;面积|area;基本|basic;以及|and, as well as;及时|in time
来不及|there isn’t enough time;立即|immediately;即使|even if;国籍|nationality;书籍|books;计算机|computer;年纪|age
纪念|commemorate;技术|technology;技能|skill;国际|international;实际|practical, actual;经济|economy;救济|relief aid
既然|since, now that;继续|continue;继承|inherit;寄信|ji4 xin4|mail a letter;寄出|ji4 chu1|send out;讲价|bargain
评价|evaluate;减少|reduce;减肥|lose weight;加减|jia1 jian3|add and subtract;建筑|building, architecture;建立|establish
关键|key point;键盘|keyboard;江水|river water;将来|the future;即将|about to;奖金|bonus;奖品|prize;下降|go down
降价|lower the price;降落|land (a plane);郊区|suburbs;郊外|outskirts;围巾|scarf;手巾|towel;现金|cash;不仅|not only;仅仅|only
尽管|jin3 guan3|even though;尽快|jin3 kuai4|as soon as possible;尽量|jin3 liang4|as much as possible;紧急|urgent
禁止|forbid;禁烟|jin4 yan1|no smoking;严禁|strictly forbid;禁区|restricted area;东京|Tokyo;京剧|Peking opera
吃惊|be shocked;惊喜|pleasant surprise;惊讶|surprised;精神|jing1 shen5|energetic, spirit;精力|energy;景色|scenery
景点|tourist spot;报警|call the police;警告|warn;竞争|compete;竟然|to one’s surprise;究竟|on earth, after all
镜子|mirror;研究|research, study;举手|raise one’s hand;举办|hold (an event);举行|hold (an event);举例|give an example
拒绝|refuse;家具|furniture;工具|tool;具体|specific;电视剧|TV series;剧本|script;剧院|theater;距离|distance;差距|gap
聚会|get-together;聚餐|dine together;绝对|absolutely;烤鸭|roast duck;烤肉|barbecued meat;科学|science
科技|science and technology;内科|internal medicine;一棵|yi4 ke1|one (tree or plant);克服|overcome;巧克力|chocolate
肯定|sure, definitely;不肯|bu4 ken3|unwilling;恐惧|fear;辛苦|xin1 ku3|hard, tiring;痛苦|pain, suffering
苦瓜|bitter melon;情况|situation;状况|condition;何况|let alone;拉开|pull open;拉手|hold hands;辣椒|chili pepper
酸辣|suan1 la4|hot and sour;麻辣|spicy and numbing;懒得|lan3 de5|can’t be bothered to;懒人|lazy person;偷懒|be lazy
浪漫|romantic;海浪|ocean wave;严厉|stern;美丽|beautiful;奖励|reward;利用|make use of;胜利|victory;顺利|go smoothly
例如|for example;例子|example;例外|exception;他俩|ta1 lia3|the two of them;连接|connect;连忙|at once;联合|unite, joint
原谅|forgive;体谅|be understanding;质量|quality;数量|quantity;列车|train;排列|arrange;系列|series;森林|forest;树林|woods
年龄|age;高龄|advanced age;另外|besides, another;流行|popular;交流|exchange, communicate;流利|fluent;混乱|chaotic
乱七八糟|luan4 qi1 ba1 zao1|a complete mess;讨论|discuss;评论|comment;无论|no matter;落叶|fallen leaves;落后|fall behind
顾虑|worry;麻将|mah-jongg;馒头|man2 tou5|steamed bun;漫画|comic;漫长|very long;帽子|hat;草帽|straw hat;外貌|looks
面貌|appearance;美好|wonderful;做梦|dream;梦想|dream, ambition;梦见|dream of;迷路|get lost;球迷|sports fan
迷信|superstition;秘密|secret;密切|close;避免|avoid;难免|hard to avoid;一秒|yi4 miao3|one second;秒表|stopwatch
人民|the people;农民|farmer;民族|ethnic group;生命|life;拼命|with all one’s might;命令|order;沉默|silent;幽默|humorous
默默|silently;母亲|mu3 qin1|mother;字母|letter (of an alphabet);羡慕|envy;耐心|patient, patience;不耐烦|impatient
苦恼|troubled;闹着玩|nao4 zhe5 wan2|just joking;吵闹|noisy;国内|domestic;内衣|underwear;新娘|bride;娘家|wife’s own family
农业|farming;农场|farm;弄坏|break, damage;弄错|nong4 cuo4|get wrong;温暖|warm;暖和|nuan3 huo5|warm;暖气|heating;偶像|idol
偶然|by chance;安排|arrange;排球|volleyball;品牌|brand;打牌|play cards;车牌|license plate;谈判|negotiate;乒乓球|ping-pong
陪同|accompany;陪伴|keep company;批评|criticize;批准|approve;大批|a large number of;皮包|leather bag;脾气|pi2 qi5|temper
发脾气|fa1 pi2 qi5|lose one’s temper;一篇|yi4 pian1|one (article);短篇|duan3 pian1|short piece;频道|TV channel
频繁|frequent;食品|food product;作品|work (of art);招聘|recruit;应聘|apply for a job;聘请|hire;泼水|splash water
活泼|lively;打破|break;破坏|destroy;破产|go bankrupt;葡萄|pu2 tao5|grape;葡萄酒|pu2 tao5 jiu3|wine
葡萄干|pu2 tao5 gan1|raisin;普通|ordinary;亲戚|qin1 qi5|relative;放弃|give up;抛弃|abandon;签名|sign one’s name;签字|sign
签证|visa;道歉|apologize;歉意|apology;强大|powerful;加强|strengthen;强调|emphasize;敲门|knock on the door;敲打|knock, tap
大桥|big bridge;过桥|guo4 qiao2|cross a bridge;桥梁|bridge;正巧|by chance;碰巧|by chance;一切|yi2 qie4|everything
亲切|kind, warm;亲人|family member;亲爱|dear;小提琴|violin;口琴|harmonica;青菜|green vegetables;青年|young person
庆祝|celebrate;国庆节|National Day;取消|cancel;取钱|withdraw money;缺点|weakness, shortcoming;缺少|lack;缺席|be absent
冷却|cool down;正确|correct;确定|make sure, certain;确实|indeed;染发|dye one’s hair;污染|pollute, pollution
传染|spread (disease);打扰|disturb;困扰|trouble;责任|responsibility;信任|trust;扔掉|throw away
扔垃圾|reng1 la1 ji1|take out the trash;仍然|still;进入|enter;入口|entrance;散会|end a meeting;伤心|sad;伤口|wound
稍微|slightly;稍等|shao1 deng3|wait a moment;社会|society;社区|community;拍摄|film, photograph;摄影|photography
摄影师|photographer;申请|apply;深色|dark color;深夜|late at night;深刻|deep, profound;甚至|even;省钱|save money;节省|save
剩下|be left over;剩饭|leftovers;剩余|remaining;失去|lose;失业|lose one’s job;消失|disappear;拾取|pick up
拾到|shi2 dao4|find (something lost);食堂|cafeteria;使得|cause, make;大使馆|embassy;姓氏|family name;显示|show, display
提示|hint, prompt;正式|formal;方式|way;形式|form;西红柿|tomato;柿子|persimmon;解释|explain;释放|release;汤匙|soup spoon
茶匙|teaspoon;钥匙|yao4 shi5|key;首都|shou3 du1|capital city;首次|first time;教授|jiao4 shou4|professor
授课|teach a class;售票|sell tickets;销售|sales, sell;零售|retail;输赢|win or lose;运输|transport;输入|enter, input
熟悉|be familiar with;成熟|mature, ripe;熟人|acquaintance;暑假|summer vacation;艺术|art;手术|surgery;帅哥|handsome guy
帅气|handsome;顺序|order, sequence;顺便|on the way, while at it;顺路|on the way;硕士|master’s degree;死亡|death
打死|beat to death;放松|relax;松树|pine tree;快速|fast;高速|high-speed;塑料|plastic;塑造|shape, create;酸奶|yogurt
酸甜|suan1 tian2|sweet and sour;随时|at any time;随着|along with;孙子|sun1 zi5|grandson;孙女|granddaughter
一台|yi4 tai2|one (machine);台阶|steps;抬头|look up;抬起|lift up;状态|state, condition;动态|movement, updates;谈话|talk
谈论|talk about;谈恋爱|be dating;鸡汤|chicken soup;喝汤|he1 tang1|have soup;躺下|lie down;躺椅|lounge chair
一趟|yi2 tang4|one trip;讨厌|dislike, annoying;外套|coat, jacket;手套|gloves;一套|yi2 tao4|a set;课堂|classroom
教堂|church;填写|fill in;填空|fill in the blank;大厅|lobby;家庭|family;法庭|court;停车|park a car;停止|stop
停车场|parking lot;通过|pass, through;通知|notify, notice;儿童|child;童年|childhood;童话|fairy tale;水桶|bucket;马桶|toilet
饭桶|rice bucket, useless person;痛快|tong4 kuai5|satisfying, to one’s heart’s content;土地|tu3 di4|land
土豆|potato;泥土|soil;推开|push open;推荐|recommend;推迟|postpone;脱衣|tuo1 yi1|undress
脱鞋|tuo1 xie2|take off one’s shoes;摆脱|break free from;袜子|wa4 zi5|socks;短袜|ankle socks;危险|dangerous
危机|crisis;微笑|smile;范围|scope;围绕|revolve around;口味|taste, preference;气味|smell;气温|air temperature;温柔|gentle
污水|sewage;误会|misunderstand;误解|misunderstand;吸引|attract;吸烟|smoke;吸管|drinking straw;可惜|what a pity
珍惜|cherish;仔细|careful;详细|detailed;细心|careful;咸菜|pickled vegetables;咸鱼|salted fish;保险|insurance;路线|route
无线|wireless;家乡|hometown;乡下|xiang1 xia5|countryside;老乡|person from the same hometown;详情|details;项目|project
选项|option;印象|impression;大象|elephant;现象|phenomenon;对象|partner, target;消费|spend, consume;效果|effect
有效|effective;效率|efficiency;辛勤|hardworking;醒来|wake up;吵醒|wake someone up;提醒|remind;幸运|lucky;幸好|fortunately
不幸|unfortunate;性格|personality;女性|female, women;男性|male, men;师兄|senior male classmate;修理|repair;装修|renovate
维修|maintain and repair;害羞|shy;优秀|excellent;秀丽|pretty;允许|allow;许多|many;程序|procedure, program
持续|last, continue;手续|procedure, paperwork;出血|bleed;血压|blood pressure;流血|bleed;压力|pressure;亚洲|Asia
亚军|runner-up;抽烟|smoke;香烟|cigarette;食盐|table salt;盐水|salt water;厌烦|be fed up with;经验|experience
实验|experiment;测验|quiz, test;表扬|praise;发扬|carry on, develop;海洋|ocean;洋人|Westerner;邀请|invite
应邀|on invitation;叶子|leaf;夜晚|night;夜里|ye4 li3|at night;疑问|question, doubt;无疑|without doubt;艺人|performer
回忆|recall, memory;记忆|memory;记忆力|memory, ability to remember;译文|translation;友谊|friendship;引起|cause;引用|quote
打印|print;赢得|win;永久|permanent;勇气|courage;优点|strong point;优惠|discount;优美|graceful;幽静|quiet and peaceful
尤其|especially;理由|reason;石油|oil;油画|oil painting;酱油|soy sauce;愉快|cheerful;与其|yu3 qi2|rather than
与众不同|yu3 zhong4 bu4 tong2|out of the ordinary;预习|prepare for a lesson;预报|forecast;天气预报|weather forecast
原来|so it turns out, originally;约会|date;大约|about, approximately;预约|make an appointment;白云|white cloud
多云|cloudy;乌云|dark cloud;允诺|promise;复杂|complicated;杂志|magazine;杂乱|messy;暂时|for now;暂停|pause;短暂|brief
规则|rule;原则|principle;增长|grow;增进|enhance;文章|article;印章|seal, stamp;账单|bill;算账|settle accounts
招生|recruit students;招手|wave;打折|give a discount;折扣|discount;打针|get a shot;方针|policy;争取|strive for;战争|war
争论|argue;整个|whole;整理|tidy up, sort out;整天|all day;整齐|neat;证明|prove, proof;身份证|ID card
证件|identification document;之前|before;之后|after;之间|between;支付|pay;一支|yi4 zhi1|one (pen, song)
橙汁|orange juice;汁水|juice;值得|zhi2 de5|be worth it;值班|be on duty;价值|value;职位|job position;辞职|resign;植物|plant
种植|zhong4 zhi2|plant, grow;防止|prevent;地址|address;网址|web address;住址|home address;手指|finger;指出|point out
至少|at least;至今|until now;同志|comrade;志愿者|volunteer;意志|willpower;素质|character, quality;众人|everyone
群众|the public;欧洲|Europe;非洲|Africa;祝福|blessing, bless;祝愿|wish;著名|famous;名著|famous work of literature
专业|major, professional;专家|expert;专门|specially;转身|turn around;转告|pass on a message;左转|turn left
赚钱|make money;安装|install;服装|clothing;包装|package;工资|wages;投资|invest;家族|family clan;小组|small group
组织|organize, organization;组成|make up, form;尊重|respect;尊敬|respect;自尊|self-respect;讲座|lecture
星座|constellation, zodiac sign;哎呀|oh no! wow!;哎呀呀|ai1 ya1 ya1|oh dear;唉呀|ai1 ya1|oh dear;黑暗|dark;暗示|hint
熬夜|stay up late;熬粥|ao2 zhou1|simmer porridge;出版|publish;版本|version;打扮|da3 ban5|dress up
扮演|play the role of;同伴|companion;翅膀|chi4 bang3|wing;肩膀|shoulder;傍晚|early evening
宝贝|bao3 bei4|baby, darling;宝宝|bao3 bao5|baby;宝贵|precious;暴力|violence;暴雨|rainstorm;彼此|each other
人民币|Chinese currency, RMB;硬币|coin;外币|foreign currency;关闭|close, shut;闭上|close (eyes, mouth);躲避|hide from
拨打|dial;拨款|allocate funds;玻璃|bo1 li5|glass;玻璃杯|bo1 li5 bei1|drinking glass;补课|make up a lesson
补充|add, supplement;分布|be spread over;公布|announce;布置|arrange, decorate;布料|cloth, fabric;裁判|referee
裁员|lay off staff;采访|interview;采取|adopt, take;采用|adopt, use;收藏|collect, save;躲藏|hide;隐藏|hide;注册|register
手册|handbook;测试|test;预测|predict;曾经|once, before;不曾|never;叉子|fork;交叉|cross;插花|arrange flowers;插入|insert
插座|power outlet;拆开|take apart, open;拆除|demolish;提倡|promote;倡议|propose;朝代|dynasty;王朝|dynasty
朝向|direction it faces;吵架|quarrel;争吵|quarrel;炒菜|stir-fry;炒饭|fried rice;炒面|fried noodles;彻底|thorough
沉重|heavy;深沉|deep, reserved;名称|name;称呼|cheng1 hu5|what one calls someone;承认|admit;承诺|promise;承受|bear
橙子|orange;橙色|orange (color);电池|battery;水池|pool, sink;尺子|ruler;尺寸|chi3 cun4|size;鸡翅|chicken wing
冲动|impulsive;冲突|conflict;充电|charge (a battery);充分|full, sufficient;虫子|insect, bug;昆虫|insect;害虫|pest;宠物|pet
宠爱|dote on;抽奖|prize draw;抽象|abstract;小丑|clown;丑闻|scandal;臭豆腐|chou4 dou4 fu5|stinky tofu;臭味|bad smell
接触|be in contact with;触摸|touch;传说|legend;传统|tradition, traditional;宣传|publicize;创造|create
创业|start a business;告辞|say goodbye;刺激|ci4 ji1|exciting, stimulate;鱼刺|fish bone;促进|promote;催促|urge
催眠|hypnotize;措施|measure, step;时代|era;现代|modern;代表|represent;代替|replace;胆小|timid;大胆|bold
一旦|once, as soon as;元旦|New Year’s Day;淡水|fresh water;清淡|light, not greasy;挡住|block;阻挡|block
档案|file, record;高档|high-end;舞蹈|dance;敌人|enemy;蝴蝶|butterfly;蝴蝶结|bow (ribbon);冷冻|freeze;果冻|jelly
洞口|entrance of a cave;山洞|cave;战斗|fight, battle;斗争|struggle;豆腐|dou4 fu5|tofu;豆浆|soy milk;黄豆|soybean
独立|independent;单独|alone;独自|alone;一堆|yi4 dui1|a pile of;堆积|pile up;矛盾|contradiction, conflict;躲开|dodge
缺乏|lack;疲乏|tired;罚款|fine;处罚|chu3 fa2|punish;番茄|tomato;繁忙|busy;繁荣|flourishing;返回|return
往返|go back and forth;广泛|wide, extensive;模范|role model;防晒|sun protection;预防|prevent;仿佛|as if;模仿|imitate
访问|visit;拜访|pay a visit;肥胖|obese;纷纷|one after another;疯狂|crazy;发疯|go crazy;疯子|madman;扶手|handrail
扶着|fu2 zhe5|holding on to;佛教|fo2 jiao4|Buddhism;政府|government;腐烂|rot;腐败|corrupt, corruption;妇女|woman
夫妇|married couple;媳妇|xi2 fu5|daughter-in-law, wife;副作用|side effect;盖子|lid;覆盖|cover
盖上|gai4 shang5|put a lid on;搞笑|funny;搞定|get it done;搞好|do well;改革|reform;皮革|leather;革命|revolution
隔壁|next door;隔开|separate;恭喜|congratulations;贡献|contribute, contribution;沟通|communicate;水沟|ditch
结构|structure;机构|organization;古代|ancient times;古老|ancient;固定|fixed;坚固|solid;冠军|champion;玫瑰|mei2 gui5|rose
衣柜|wardrobe;柜子|cabinet;柜台|counter;滚动|roll, scroll;翻滚|roll over;锅盖|pot lid;平底锅|frying pan;包裹|package
哈哈|haha;哈密瓜|Hami melon;包含|contain;含有|contain;遗憾|regret, pity;平衡|balance;衡量|measure, weigh;猴子|monkey
猴年|Year of the Monkey;胡子|beard;胡说|talk nonsense;胡同|hu2 tong4|alley;湖水|lake water;湖边|lakeside
湖面|lake surface;模糊|mo2 hu5|blurry, vague;迷糊|mi2 hu5|dazed;含糊|han2 hu5|vague;糊口|scrape by
华人|person of Chinese descent;豪华|luxurious;中华|China;光滑|smooth;滑倒|slip and fall;滑冰|ice-skate;缓解|relieve
缓慢|slow;灰色|gray;灰尘|dust;灰心|lose heart;发挥|bring into play;挥手|wave;指挥|conduct, direct;恢复|recover;汇报|report
汇率|exchange rate;词汇|vocabulary;实惠|good value;智慧|wisdom;聪慧|bright, clever;车祸|car accident;灾祸|disaster
肌肉|muscle;肌肤|skin;疾病|disease;残疾|disability;集合|gather;集中|concentrate;收集|collect;编辑|edit, editor;拥挤|crowded
挤满|be packed with;古迹|historic site;痕迹|trace;奇迹|miracle;佳节|festive holiday;最佳|best;嘉宾|honored guest
指甲|zhi3 jia5|fingernail;甲板|deck (of a ship);驾驶|drive;驾照|driver’s license;打架|fight;书架|bookshelf
艰难|difficult;艰苦|tough, hard;捡起|jian3 qi3|pick up;剪发|jian3 fa4|get a haircut;剪纸|paper cutting;逐渐|gradually
渐渐|gradually;实践|practice;践踏|trample;纸浆|paper pulp;浇水|water (plants);浇花|jiao1 hua1|water flowers
谨慎|cautious;敬礼|salute;敬业|dedicated to one’s work;救命|help! save a life;救护车|ambulance;抢救|rescue;结局|ending
当局|authorities;橘子|tangerine;橘子汁|ju2 zi5 zhi1|orange juice;巨大|huge;巨人|giant;捐款|donate money;捐赠|donate
卷子|juan4 zi5|exam paper;试卷|exam paper;军队|army;军人|soldier;平均|average;均匀|jun1 yun2|even;靠近|get close to
可靠|reliable;依靠|rely on;一颗|yi4 ke1|one (small round thing);颗粒|grain, particle;控制|control;遥控器|remote control
仓库|warehouse;水库|reservoir;车库|garage;宽大|roomy;宽度|width;款式|style;存款|savings, deposit;贷款|loan;狂风|fierce wind
吃亏|come off worse;幸亏|fortunately;亏损|lose money;扩大|expand;扩展|extend;包括|include;概括|sum up;括号|brackets
浏览|browse;浏览器|web browser;游览|go sightseeing;新郎|groom;牛郎|cowherd;劳动|physical work;疲劳|tired;勤劳|hardworking
姥姥|grandma (mother’s side);姥爷|grandpa (mother’s side);泪水|tears;流泪|shed tears;类型|type;人类|humankind
类似|similar;厘米|centimeter;梨子|pear;雪梨|snow pear;梨树|pear tree;立刻|at once;恋爱|be in love;恋人|lover
失恋|go through a breakup;良好|good;优良|fine, good;善良|kind-hearted;粮食|liang2 shi5|grain, food;口粮|food ration
治疗|treat, treatment;医疗|medical care;激烈|intense;热烈|enthusiastic;强烈|strong, intense;临时|temporary;面临|face
光临|honor with a visit;来临|arrive, approach;灵活|flexible;心灵|heart and soul;铃声|ringtone, bell;门铃|doorbell
领导|lead, leader;领带|necktie;本领|skill;恐龙|dinosaur;水龙头|faucet;龙年|Year of the Dragon;漏水|leak (water)
漏洞|loophole;大陆|mainland, continent;陆续|one after another;陆地|land;录音|record sound;记录|record
录取|admit (a student);逻辑|logic;网络|network, internet;联络|get in touch;利率|interest rate;概率|probability
骂人|swear at someone;责骂|scold;玫瑰花|mei2 gui5 hua1|rose;媒体|media;多媒体|multimedia;魅力|charm;秘书|secretary
神秘|mysterious;失眠|have insomnia;睡眠|sleep;描写|describe;描述|describe;扫描|scan;过敏|be allergic;敏感|sensitive
敏捷|agile;模特|mo2 te4|fashion model;模型|model;规模|scale;陌生|unfamiliar;陌生人|stranger;冷漠|cold, indifferent
某人|someone;某些|certain, some;木头|mu4 tou5|wood;木材|lumber;屏幕|screen;字幕|subtitles;开幕式|opening ceremony
无奈|have no choice;念书|study, read aloud;想念|miss (someone);概念|concept;浓厚|thick, strong;浓度|concentration
欧元|euro;派对|party;派出所|police station;培训|train, training;培养|cultivate, train;赔偿|compensate;赔钱|lose money
配合|cooperate;分配|assign, distribute;花盆|flowerpot;脸盆|washbasin;盆地|basin (land);碰见|run into;碰到|run into
马匹|horses;匹配|match;骗子|con artist;骗人|deceive people;受骗|be cheated;拼音|pinyin;文凭|diploma;凭借|rely on
婆婆|po2 po5|husband’s mother;外婆|grandma (mother’s side);老婆|lao3 po2|wife;齐全|complete;企业|company;企图|attempt
机器|ji1 qi4|machine;机器人|robot;电器|electrical appliance;武器|weapon;深浅|depth;浅色|light color;墙壁|wall
墙上|qiang2 shang5|on the wall;城墙|city wall;抢先|be the first to;悄悄|quietly;静悄悄|very quiet;茄子|eggplant
番茄酱|ketchup;后勤|logistics;穷人|poor people;贫穷|poor;弯曲|bend, curved;趋势|trend;权利|right;权力|power;劝告|advise
劝说|persuade;人群|crowd;群体|group;燃烧|burn;燃料|fuel;绕路|rao4 lu4|take a detour;忍受|bear;忍不住|can’t help
忍耐|be patient, endure;光荣|glorious;柔软|soft;软件|software;利润|profit;湿润|moist;弱点|weak point;软弱|weak
洒水|sa3 shui3|sprinkle water;傻瓜|fool;傻子|fool;傻笑|giggle;大厦|tall building;晒太阳|sunbathe;晾晒|dry in the sun
删除|delete;删掉|shan1 diao4|delete;扇子|fan;电风扇|electric fan;电扇|electric fan;善于|be good at;改善|improve
擅长|be good at;擅自|without permission;欣赏|enjoy, appreciate;赏月|admire the moon;蛇年|Year of the Snake
毒蛇|poisonous snake;宿舍|dormitory;设计|design;设施|facilities;伸手|reach out one’s hand;延伸|extend;神奇|magical
神话|myth;慎重|careful;不慎|by accident;上升|rise;升级|upgrade;提升|raise, improve;升高|rise;战胜|defeat;名胜|famous sight
诗人|poet;诗歌|poetry;实施|carry out;施工|be under construction;湿度|humidity;潮湿|damp;石头|shi2 tou5|stone
行驶|drive, travel;驾驶员|driver;相似|similar;优势|advantage;姿势|posture;手势|gesture;装饰|decorate;首饰|jewelry
遵守|obey (rules);守护|guard;特殊|special;属于|belong to;金属|metal;老鼠|mouse, rat;松鼠|squirrel;鼠标|computer mouse
叙述|tell, narrate;摔坏|shuai1 huai4|drop and break;税收|tax revenue;交税|jiao1 shui4|pay tax;关税|tariff;私人|private
自私|selfish;搜索|search;风俗|custom;习俗|custom;严肃|serious;吃素|be vegetarian;因素|factor;住宿|accommodation
碎片|fragment;破碎|broken;损失|loss;损害|damage;缩小|shrink, reduce;缩短|shorten;压缩|compress;线索|clue;锁门|lock the door
开锁|unlock;桃子|peach;桃花|peach blossom;替换|replace;挑战|challenge;贴纸|sticker;贴上|tie1 shang5|stick on;统一|unify
投票|vote;投入|put into;投诉|complain formally;前途|future prospects;长途|long-distance;用途|use;兔子|rabbit
兔年|Year of the Rabbit;团队|team;团结|unite;团圆|family reunion;退出|quit, exit;退货|return goods;后退|step back
拖延|put off;拖地|mop the floor;转弯|turn a corner;威胁|threaten;权威|authority;违反|break (a rule);违法|illegal;唯一|only
维持|maintain;维护|protect, maintain;思维|thinking;伟大|great;伟人|great person;结尾|ending;未来|the future;从未|never
未必|not necessarily;胃口|appetite;胃病|stomach trouble;胃疼|wei4 teng2|stomachache;安慰|comfort;稳定|stable;平稳|steady
卧室|bedroom;卧铺|sleeper bunk;握手|shake hands;掌握|master, grasp;队伍|dui4 wu3|team, troops;武术|martial arts
武功|martial arts skill;烟雾|smoke, smog;大雾|da4 wu4|thick fog;前夕|eve;分析|analyze;出席|attend;主席|chairperson
空闲|free time;休闲|leisure;闲人|person with nothing to do;明显|obvious;显得|appear, seem;显然|clearly;县城|county town
县长|county head;有限|limited;限制|limit;无限|unlimited;献花|offer flowers;车厢|train car;分享|share;享受|enjoy;橡皮|eraser
橡胶|rubber;推销|promote sales;畅销|sell well;肖像|portrait;生肖|Chinese zodiac animal;协会|association;协议|agreement
协助|assist;倾斜|slant;斜坡|slope;欣慰|gratified;形状|shape;形成|form;形象|image;大型|large-scale;发型|hairstyle
虚心|modest, open-minded;谦虚|modest;虚假|false;情绪|mood, emotion;宣布|announce;寻求|seek;咨询|consult;询问|ask
查询|look up, inquire;训练|train;教训|jiao4 xun5|lesson, scold;迅速|rapid;押金|deposit;抵押|mortgage;鸭子|duck
鸭肉|ya1 rou4|duck meat;啊呀|oh my;延长|extend;延期|postpone;沿着|along;沿海|coastal;弯腰|bend over;腰带|belt
腰疼|yao1 teng2|back pain;摇头|shake one’s head;动摇|waver;咬牙|grit one’s teeth;咬人|yao3 ren2|bite people
依赖|depend on;依然|still;移动|move;移民|immigrate, immigrant;遗产|inheritance;遗传|inherit (genes)
乙方|party B (contract);一亿|yi2 yi4|one hundred million;十亿|one billion;意义|significance;义务|duty;正义|justice
利益|interests, benefit;有益|beneficial;营业|be open for business;经营|run (a business);反映|reflect
放映|show (a film);坚硬|hard;硬件|hardware;拥有|own;悠久|long-standing;悠闲|leisurely;犹豫|you2 yu4|hesitate;犹如|be like
幼小|young and small;业余|spare-time, amateur;多余|unnecessary;其余|the rest;娱乐|entertainment;玉器|jade object
领域|field, area;区域|area;比喻|metaphor;寓言|fable;公寓|apartment;寓意|moral, message;圆形|circle;圆满|satisfactory
来源|source;资源|resources;能源|energy source;怨恨|resent;装载|load;下载|xia4 zai4|download;载客|carry passengers
载重|load capacity;赞成|approve of;称赞|praise;点赞|like (a post);糟糕|terrible, too bad;乱糟糟|a mess;造成|cause
制造|make, manufacture;赠送|give as a gift;赠品|free gift;爆炸|explode;炸弹|bomb;摘下|zhai1 xia4|take off
采摘|pick (fruit);窄小|narrow and small;占用|take up;占领|occupy;战士|soldier, fighter;上涨|rise;涨价|go up in price
掌声|applause;手掌|palm;召开|hold (a meeting);号召|call on;哲学|philosophy;珍贵|precious;珍珠|pearl;诊断|diagnose
门诊|outpatient clinic;一阵|yi2 zhen4|a while, a burst;地震|earthquake;震惊|shock;震动|vibrate, shake
特征|characteristic;象征|symbolize;征求|ask for (opinions);挣钱|earn money;政治|politics;政策|policy;编织|weave, knit
执行|carry out;执照|license;制作|make;制度|system, institution;治病|treat an illness;导致|lead to;一致|unanimous
智力|intelligence;智能|smart (device);位置|wei4 zhi5|position, place;设置|set up, settings;小猪|xiao3 zhu1|piglet
竹子|bamboo;竹林|bamboo forest;逐步|step by step;煮饭|cook rice;煮面|zhu3 mian4|cook noodles
煮鸡蛋|zhu3 ji1 dan4|boil an egg;建筑师|architect;建筑物|building;抓住|catch hold of;抓紧|make the most of (time)
撞车|crash (a car);碰撞|collide;追求|pursue;追赶|chase after;追上|catch up with;姿态|attitude, posture;紫色|purple
紫菜|dried seaweed;综合|combine, overall;综艺|variety show;阻止|stop, prevent;阻碍|get in the way of;喝醉|get drunk
醉酒|be drunk;遵照|in line with;障碍|obstacle;妨碍|get in the way of;岸边|shore;海岸|coast;昂贵|expensive
拔牙|pull a tooth;拔河|tug-of-war;海拔|height above sea level;摆放|place, arrange;摆动|swing;拜年|pay a New Year visit
拜拜|bai2 bai2|bye-bye;崇拜|worship, idolize;榜样|role model;排行榜|ranking list;细胞|cell;同胞|fellow countryman
爆发|break out, erupt;爆米花|popcorn;悲伤|sad;悲观|pessimistic;悲剧|tragedy;一辈子|yi2 bei4 zi5|a lifetime;长辈|elder
前辈|senior;奔跑|run fast;逼迫|force;手臂|arm;双臂|both arms;编写|write, compile;士兵|soldier;当兵|serve in the army
脖子|bo2 zi5|neck;围脖|scarf;捕鱼|catch fish;捕捉|catch, capture;被捕|be arrested;财产|property;发财|get rich
踩到|cai3 dao4|step on;踩踏|trample;残忍|cruel;侧面|side;决策|decision;策略|strategy;火柴|match (for fire)
柴火|chai2 huo5|firewood;柴油|diesel;补偿|compensate;无偿|free of charge;流畅|smooth, fluent;舒畅|carefree
抄写|copy by hand;小抄|cheat sheet;嘲笑|laugh at, mock;自嘲|laugh at oneself;潮流|trend;高潮|climax, high tide
撤退|retreat;撤销|cancel;大臣|minister (to a ruler);趁机|seize the chance;趁热|chen4 re4|while it’s hot
趁早|as early as possible;撑伞|cheng1 san3|hold an umbrella;支撑|support;吃撑|chi1 cheng1|be too full
呈现|appear, show;惩罚|punish;奖惩|rewards and penalties;崇高|noble;发愁|worry;忧愁|worried, sad;筹备|prepare
筹款|raise funds;储存|store;储蓄|savings;一串|yi2 chuan4|a string of;羊肉串|lamb skewer;闯红灯|run a red light
垂直|vertical;单纯|simple, innocent;纯净水|chun2 jing4 shui3|purified water;瓷器|porcelain;瓷砖|ceramic tile
匆忙|in a hurry;匆匆|hurriedly;吃醋|be jealous;脆弱|fragile;干脆|simply, straightforward;英寸|inch;挫折|setback
搭配|pair, match;搭车|get a ride;呆在|dai1 zai4|stay in;发呆|stare blankly;借贷|borrow and lend
耽误|dan1 wu5|delay, hold up;诞生|be born;寿诞|birthday (formal);海岛|island;小岛|small island;水稻|rice;稻田|rice field
道德|morality;德国|Germany;一滴|yi4 di1|a drop of;水滴|drop of water;滴水|drip;抵达|arrive;抵抗|resist;皇帝|emperor
帝国|empire;吊桥|suspension bridge;上吊|hang oneself;跌倒|fall down;头顶|top of the head;山顶|mountaintop;屋顶|roof
一栋|yi2 dong4|one (building);逗留|stay, stop over;逗笑|make laugh;监督|supervise;病毒|virus;毒品|drugs
中毒|zhong4 du2|be poisoned;渡过|get through, cross;过渡|transition;端午节|Dragon Boat Festival;极端|extreme
端正|proper, upright;蹲下|squat down;夺取|seize;争夺|fight over;额头|e2 tou2|forehead;金额|amount of money
名额|number of places;恶劣|very bad;恶意|ill will;帆船|sailboat;平凡|ordinary;凡是|every, all
犯错|fan4 cuo4|make a mistake;犯罪|commit a crime;犯人|prisoner;不妨|bu4 fang2|might as well;脂肪|fat;肺炎|pneumonia
气氛|atmosphere, mood;氛围|atmosphere;粉色|pink;奶粉|milk powder;粉笔|chalk;愤怒|angry;气愤|angry;山峰|mountain peak
高峰|peak;蜜蜂|bee;蜂蜜|honey;奉献|devote oneself;浮动|float, vary;辅导|tutor;辅助|assist;赋予|give (a quality)
天赋|natural gift;尴尬|gan1 ga4|awkward;肝脏|liver;岗位|post, job;站岗|stand guard;下岗|be laid off;香港|Hong Kong
港口|port;稿子|draft;割草|ge1 cao3|cut grass;收割|harvest;割伤|cut (injure);攻击|attack;进攻|attack;皇宫|imperial palace
故宫|the Forbidden City;子宫|womb;巩固|strengthen;孤独|lonely;孤单|alone, lonely;孤儿|orphan;股票|stock, share
股市|stock market;股东|shareholder;骨头|gu3 tou5|bone;排骨|pork ribs;骨折|fracture;拐弯|turn a corner;拐角|corner
官员|official;法官|judge;一贯|consistent;贯穿|run through;罐头|guan4 tou5|canned food;罐子|jar;归还|return (something)
回归|return;乌龟|turtle;海龟|sea turtle;轨道|track, orbit;铁轨|railroad track;跪下|kneel down;棍子|stick;木棍|wooden stick
内涵|deeper meaning;涵盖|cover, include;罕见|rare;干旱|drought, dry;旱灾|drought;毫升|milliliter;毫米|millimeter
毫不|not at all;自豪|proud;消耗|use up;耗时|time-consuming;核心|core;核桃|walnut;审核|review, check;嘿嘿|heh heh;伤痕|scar
狠心|heartless;狠狠|ruthlessly, hard;可恨|hateful;痛恨|hate deeply;横向|horizontal;横线|horizontal line;横穿|cross
宏伟|magnificent;宏大|grand;洪水|flood;防洪|flood control;水壶|kettle;茶壶|teapot;幻想|fantasy, imagine;梦幻|dreamlike
科幻|science fiction;患者|patient;患病|fall ill;皇后|empress;绘画|painting, draw;混合|mix;疑惑|puzzled;困惑|confused
打击|hit, blow;吉他|guitar;吉利|lucky;吉祥|lucky;寂寞|lonely;寂静|silent;夹子|jia1 zi5|clip
夹菜|jia1 cai4|pick up food with chopsticks;出嫁|get married (of a woman);嫁给|jia4 gei3|marry (a man)
嫁人|get married (of a woman);庄稼|zhuang1 jia5|crops;庄稼人|zhuang1 jia5 ren2|farmer;尖叫|scream;笔尖|tip of a pen
监控|monitor, surveillance;监视|keep watch on;兼职|part-time job;兼顾|balance two things;宝剑|sword;借鉴|learn from
鉴定|appraise;火箭|rocket;箭头|arrow;射箭|archery;果酱|jam;辣椒酱|chili sauce;胶水|glue;胶带|sticky tape;胡椒|pepper
焦急|anxious;焦虑|anxious;焦点|focus;杰出|outstanding;杰作|masterpiece;清洁|clean;整洁|neat and clean;简洁|concise
便捷|quick and convenient;快捷|quick;截止|end, close;戒烟|quit smoking;戒酒|quit drinking
使劲|shi3 jin4|use all one’s strength;干劲|gan4 jin4|drive, energy;井水|well water;井口|mouth of a well;颈部|neck
途径|way, channel;田径|track and field;纠正|correct;纠纷|dispute;舅舅|uncle (mother’s brother)
舅妈|wife of mother’s brother;菊花|chrysanthemum;规矩|gui1 ju5|rule, manners;俱乐部|club;惧怕|be afraid;细菌|bacteria
真菌|fungus;报刊|newspapers and magazines;刊登|publish;砍价|bargain;砍树|kan3 shu4|cut down a tree;抗议|protest
反抗|resist;枯燥|boring, dry;干枯|withered;冷酷|cold, heartless;残酷|cruel;夸奖|praise;夸张|exaggerate;反馈|feedback
宽阔|wide;广阔|vast;啦啦队|cheerleaders;好啦|hao3 la5|all right!;走啦|zou3 la5|I’m off!;信赖|trust;兰花|orchid
拦住|stop, block;阻拦|stop;栏目|column, section;专栏|newspaper column;破烂|worn-out;烂掉|lan4 diao4|rot away
狼狗|wolfdog;灰狼|hui1 lang2|gray wolf;走廊|hallway;画廊|art gallery;开朗|cheerful, outgoing;朗读|read aloud;晴朗|sunny
牢固|firm;牢记|remember firmly;牢房|prison cell;打雷|thunder;雷雨|thunderstorm;雷电|thunder and lightning
一粒|yi2 li4|one (grain);米粒|grain of rice;可怜|pitiful;怜爱|love tenderly;项链|necklace;拉链|zipper
鼻梁|bridge of the nose;晾干|hang out to dry;晾衣服|liang4 yi1 fu5|hang out clothes to dry;优劣|good and bad
劣势|disadvantage;淋雨|lin2 yu3|get caught in the rain;淋浴|shower;灯笼|deng1 long5|lantern;笼子|long2 zi5|cage
露天|outdoor;暴露|expose;露水|dew;轮流|take turns;轮子|wheel;轮船|steamship;履行|carry out (a duty);履历|résumé;省略|omit
忽略|overlook;蚂蚁|ant;干嘛|gan4 ma2|what for?;好嘛|hao3 ma5|come on, please;埋头|bury oneself in work
埋没|bury, go unnoticed;迈步|take a step;迈进|stride forward;小麦|wheat;麦子|wheat;盲人|blind person;盲目|blindly
贸易|trade;外贸|foreign trade;眉毛|mei2 mao5|eyebrow;梅花|plum blossom;煤气|gas (for cooking);采煤|mine coal
弥补|make up for;弥漫|fill the air;甜蜜|sweet, happy;蜜月|honeymoon;棉花|mian2 hua5|cotton;棉衣|padded jacket
勉强|mian3 qiang3|barely, reluctantly;奇妙|marvelous;美妙|wonderful;巧妙|clever;灭火|put out a fire;消灭|wipe out
摩托车|motorcycle;按摩|massage;摩擦|friction;纳税|pay taxes;容纳|hold, have room for;水泥|cement;模拟|simulate;虚拟|virtual
扭头|turn one’s head;扭伤|sprain;发怒|get angry;诺言|promise;盼望|look forward to;期盼|look forward to;庞大|huge
泡茶|make tea;泡面|instant noodles;灯泡|light bulb;佩服|pei4 fu5|admire;佩戴|wear (a badge, jewelry)
喷水|pen1 shui3|spray water;捧场|show support;捧着|peng3 zhe5|holding in both hands
披着|pi1 zhe5|draped over the shoulders;披风|cape;飘扬|flutter;飘动|float, drift;贫困|poor;山坡|hillside;迫切|urgent
被迫|be forced to;压迫|oppress;扑克|playing cards;扑灭|put out (a fire);朴素|simple, plain;朴实|down-to-earth
铺路|pave the way;铺床|make the bed;铺开|pu1 kai1|spread out;欺负|qi1 fu5|bully;欺骗|deceive;下棋|play chess
象棋|Chinese chess;围棋|Go (board game);国旗|national flag;红旗|red flag;旗子|flag;启发|inspire;启动|start up
恰好|just right, by luck;恰当|appropriate;牵手|hold hands;牵挂|worry about;谦让|let others go first;潜水|dive
潜力|potential;手枪|pistol;开枪|shoot (a gun);口腔|mouth (medical);瞧见|see;瞧不起|look down on;倾听|listen carefully
倾向|tend to;委屈|wei3 qu5|feel wronged;屈服|give in;渠道|channel;娶妻|marry a wife;迎娶|marry (a wife);圆圈|circle
圈子|social circle;优惠券|coupon;入场券|admission ticket;券商|securities broker;土壤|soil;金融|finance;融化|melt
融合|blend together;撒手|let go;撒野|behave wildly;塞车|traffic jam;瓶塞|bottle stopper;塞满|stuff full
嗓子|throat, voice;嗓音|voice;丧失|lose;丧气|sang4 qi5|unlucky;自杀|kill oneself;杀死|kill;杀毒|remove a virus;刹车|brake
急刹车|brake suddenly;刹住|sha1 zhu4|brake to a stop;鲨鱼|shark;筛选|screen, select;筛子|sieve;闪电|lightning;闪光|flash
尚未|not yet;时尚|fashion;高尚|noble;舌头|she2 tou5|tongue;舌尖|tip of the tongue;发射|launch;射击|shoot;涉及|involve
干涉|interfere;审查|examine, review;外甥|wai4 sheng5|sister’s son;外甥女|wai4 sheng5 nü3|sister’s daughter;盛大|grand
盛行|be popular;丰盛|lavish (meal);狮子|shi1 zi5|lion;长寿|long life;寿命|life span;寿司|sushi;薯条|French fries
红薯|sweet potato;马铃薯|potato;竖起|hold upright;竖线|shu4 xian4|vertical line;漱口|rinse one’s mouth;洗漱|wash up
衰老|grow old;衰退|decline;瞬间|instant;一瞬间|in an instant;一艘|yi4 sou1|one (ship);宝塔|pagoda;铁塔|iron tower
踏实|ta1 shi5|steady, at ease;踏上|step onto;淘汰|eliminate;论坛|forum;花坛|flower bed;探索|explore;探望|visit
试探|sound out, probe;二氧化碳|carbon dioxide;碳酸|carbonic acid;低碳|low-carbon;烫伤|burn (by heat)
烫发|perm one’s hair;掏钱|pay up;掏出|take out;逃跑|run away;逃课|skip class;逃避|avoid, escape;淘气|naughty
淘金|pan for gold;添加|add;增添|add;田野|fields;农田|farmland;铜牌|bronze medal;铜像|bronze statue;话筒|microphone
手电筒|flashlight;偷偷|secretly;小偷|thief;偷看|peek;透明|transparent;徒弟|tu2 di4|apprentice;吐出|tu3 chu1|spit out
吐字|pronounce words;谈吐|way of speaking;吞下|tun1 xia4|swallow;吞没|swallow up;委托|entrust;托儿所|nursery
拜托|please, I beg you;挖洞|dig a hole;挖土|wa1 tu3|dig up soil;娃娃|wa2 wa5|doll, baby;洋娃娃|yang2 wa2 wa5|doll
哇哇|waah (crying);好哇|hao3 wa5|great!;歪斜|crooked;歪曲|distort;顽皮|naughty;顽固|stubborn;顽强|tenacious;灭亡|perish
国王|king;女王|queen;委员|committee member;委员会|committee;所谓|so-called;无所谓|not care;称谓|title, form of address
肥沃|fertile;沃土|fertile soil;乌黑|jet-black;清晰|clear;明晰|clear;儿媳|daughter-in-law;吓人|scary;吓坏|be terrified
惊吓|frighten;嫌弃|look down on;嫌疑人|suspect;陷入|fall into;缺陷|defect;陷害|frame someone;不祥|ominous;通宵|all night
夜宵|late-night snack;元宵节|Lantern Festival;歇息|rest;停歇|stop, pause;和谐|harmonious;谐音|sound-alike
携带|xie2 dai4|carry;携手|hand in hand;机械|machine;器械|equipment;薪水|xin1 shui5|salary;月薪|monthly salary
年薪|annual salary;胸口|chest;胸部|chest;英雄|hero;雄伟|majestic;雄性|male (animal);袖子|sleeve;短袖|short sleeve
叙事|narrate;含蓄|reserved, implied;旋转|rotate;旋律|melody;上旬|first ten days of the month
中旬|middle ten days of the month;下旬|last ten days of the month;循环|cycle;遵循|follow;通讯|communication
资讯|information;淹没|flood, submerge;淹死|drown;发炎|become inflamed;炎症|inflammation;鲜艳|brightly colored
艳丽|gorgeous;宴会|banquet;宴请|host a dinner for;中央|center;央行|central bank;信仰|belief;仰望|look up at;氧气|oxygen
缺氧|lack oxygen;发痒|itch;痒痒|yang3 yang5|itch;遥远|far away;遥控|remote control;野外|the wild;野餐|picnic;野生|wild
液体|liquid;血液|blood;仪式|ceremony;仪器|instrument;礼仪|etiquette;白蚁|termite;优异|excellent;奇异|strange;异常|abnormal
抑制|restrain;压抑|depressed, hold back;防疫|epidemic prevention;免疫|immunity;疫情|epidemic;婚姻|marriage;隐私|privacy
英国|the United Kingdom;英勇|heroic;婴儿|baby;婴幼儿|infants and toddlers;女婴|baby girl;新颖|new and original
聪颖|clever;涌现|emerge in large numbers;涌入|pour in;忧虑|worry;担忧|worry;给予|ji3 yu3|give (formal);授予|award
予以|give (formal);浴室|bathroom;浴巾|bath towel;食欲|appetite;欲望|desire;富裕|well-off;充裕|plentiful;荣誉|honor
名誉|reputation;信誉|credibility;援助|help, aid;救援|rescue;支援|support;活跃|active, lively;跳跃|jump;头晕|dizzy;晕倒|faint
晕车|yun4 che1|get carsick;孕妇|pregnant woman;灾难|disaster;灾害|disaster;火灾|fire (disaster);遭到|suffer
遭遇|meet with (misfortune);噪音|noise;噪声|noise;干燥|dry;挣扎|zheng1 zha2|struggle;扎实|zha1 shi5|solid
扎针|zha1 zhen1|give acupuncture or a shot;住宅|residence;宅男|stay-at-home guy, geek;宅子|house;粘贴|paste
粘住|zhan1 zhu4|stick to;粘上|zhan1 shang5|stuck on;崭新|brand new;打仗|fight a war;保障|guarantee;故障|breakdown
枕头|zhen3 tou5|pillow;枕套|pillowcase;小镇|xiao3 zhen4|small town;城镇|town;镇静|calm;睁开|open (one’s eyes)
睁眼|open one’s eyes;症状|symptom;病症|illness;树枝|branch;枝叶|branches and leaves;油脂|grease
侄子|nephew (brother’s son);侄女|niece (brother’s daughter);养殖|breed, farm (animals);繁殖|breed;秩序|order
红肿|red and swollen;水肿|swelling from fluid;浮肿|puffy, swollen;广州|Guangzhou;州长|governor
八宝粥|eight-treasure porridge;白粥|plain rice porridge;喝粥|he1 zhou1|eat porridge;步骤|step, procedure;珠宝|jewelry
珠子|bead;植株|plant;一株|yi4 zhu1|one (plant);诸位|everyone (formal);诸多|many;砖头|zhuan1 tou5|brick;砖块|brick
化妆|put on makeup;化妆品|cosmetics;妆容|makeup look;村庄|village;庄重|solemn;壮观|magnificent;强壮|strong
颈椎|vertebrae of the neck;腰椎|vertebrae of the lower back;捉住|catch;捉弄|play tricks on;棕色|brown
棕红|reddish-brown;失踪|go missing;跟踪|follow, track;踪迹|trace, tracks;粽子|sticky rice dumpling
肉粽|rou4 zong4|sticky rice dumpling with meat;节奏|rhythm;演奏|perform (music);伴奏|accompany (music);祖国|homeland
祖先|ancestors;祖父|grandfather;钻研|study deeply;钻进|get into;罪犯|criminal;得罪|de2 zui4|offend
`);

/** Meanings to correct on words that keep their normal place. */
export const correctedWords = parse(`
重点|zhong4 dian3|key point;电子|electronic;报道|report;对方|the other side;面对|face;后果|consequence
机关|government office;意见|yi4 jian4|opinion;看来|it seems;道理|dao4 li3|reason;同时|at the same time
校名|school name;作为|as, act as;后来|later;原始|original;简介|brief introduction;运用|use, apply;现场|the scene, live
分别|respectively, part;存储|store;储备|reserve, store up;行为|xing2 wei2|behavior;行业|hang2 ye4|industry
人物|character, figure;对手|opponent;业务|business;事务|affairs;方面|aspect;主任|director;深入|go deep into
调查|diao4 cha2|investigate;调动|diao4 dong4|transfer;调研|diao4 yan2|do research;处理|chu3 li3|handle
处于|chu3 yu2|be in (a state);主角|zhu3 jue2|leading role;角色|jue2 se4|role;结实|jie1 shi5|sturdy
内脏|nei4 zang4|internal organs;心脏|xin1 zang4|heart;导弹|dao3 dan4|missile;子弹|zi3 dan4|bullet
参与|can1 yu4|take part in;店铺|dian4 pu4|shop;床铺|chuang2 pu4|bed;率领|shuai4 ling3|lead
率先|shuai4 xian1|take the lead;记载|ji4 zai3|record in writing;埋怨|man2 yuan4|complain;市长|shi4 zhang3|mayor
部长|bu4 zhang3|minister;团长|tuan2 zhang3|head of a delegation;秘书长|mi4 shu1 zhang3|secretary-general
检察院|public prosecutor’s office;尚书|ancient high official;百科|encyclopedic;占便宜|zhan4 pian2 yi5|take advantage
小便宜|xiao3 pian2 yi5|small gain;便宜货|pian2 yi5 huo4|bargain item;气候|climate;和尚|he2 shang5|Buddhist monk
自觉|self-disciplined, aware;板块|section, tectonic plate;四周|all around;万岁|long live!;岁月|years;代谢|metabolism
兴致|mood, enthusiasm;事宜|matters, arrangements;也好|that’s fine too;只见|see only;不知|not know
桌面|tabletop, desktop;帮手|helper;对比|compare, contrast;词条|dictionary entry;介质|medium;知己|close friend
转让|transfer ownership;思考|think, ponder;为何|why;地位|status;早已|long ago;而已|that’s all;自由泳|freestyle (swimming)
温饱|food and clothing;饱满|full, plump;参考|refer to, reference;层次|level, layer;衬托|set off, highlight
初步|preliminary;担任|hold the post of;典型|typical;冬瓜|winter melon;手段|means, method;耳目|eyes and ears, spies
活该|serves you right;金刚|King Kong, diamond;环节|link, step (in a process);不在乎|bu2 zai4 hu5|not care
合乎|conform to;境界|level, state (of mind);居然|surprisingly;根据地|base area;康复|recover (health)
安康|safe and healthy;仍旧|still;邻近|nearby;代码|code;铅笔刀|pencil sharpener;暂且|for now;源泉|source
后脑勺|back of the head;约束|restrain;印刷|print;挺进|push forward;卫星|satellite;必需|essential;饮酒|drink alcohol
应有|proper, due;待遇|treatment, pay;优越|superior;注重|emphasize;背心|vest, tank top;怀抱|embrace;十倍|ten times
传播|spread;操作|operate;考察|inspect, investigate;工程|project, engineering;成语|idiom;鼓吹|advocate, preach
如此|like this, so;达到|reach (a goal);接待|receive (guests);传递|pass on;签订|sign (an agreement)
整顿|rectify, tidy up;奋斗|strive;能否|whether or not;否定|deny, negate;福利|benefits, welfare
师父|shi1 fu5|master (teacher of a skill);对付|dui4 fu5|deal with;负担|burden;胳臂|ge1 bei5|arm
挂牌|be listed, put up a sign;招呼|zhao1 hu5|greet;寒意|chill;怀里|huai2 li3|in one’s arms;家伙|jia1 huo5|guy
大伙|everyone;积极性|motivation, initiative;基地|base;技艺|skill;经济学|economics;既是|since, being both
寄托|place (hope) on;减轻|lighten;江湖|the outside world, rivers and lakes;将军|general;骄人|impressive
京城|capital city;竞选|run for election;镜头|lens, camera shot;聚居|live together in one area;绝不|absolutely not
绝望|despair;懒腰|a stretch (of the body);浪潮|wave, tide;壮丽|magnificent;谅解|understand and forgive
列为|be listed as;另类|alternative, offbeat;地貌|landform;能耐|neng2 nai5|ability
娘娘|niang2 niang5|empress, imperial consort;暖流|warm current;陪审员|juror;招聘会|job fair;却是|but it is;退却|retreat
忘却|forget;感染|infect;干扰|interfere;阴森|gloomy, spooky;稍后|a little later;申报|declare, report
重申|chong2 shen1|restate;过剩|surplus;授权|authorize;避暑|escape the summer heat;暑期|summer vacation;统帅|commander
儿孙|children and grandchildren;抬举|tai2 ju5|praise, favor (someone);探讨|discuss, explore;危急|critical
不惜|not hesitate to;不详|unknown, not given;端详|duan1 xiang5|look over carefully;艰辛|hardship
清醒|awake, clear-headed;怕羞|shy;秀才|xiu4 cai5|scholar;盐度|salt level;不厌|not tire of;引进|bring in, introduce
幽灵|ghost;由此|from this;与否|whether or not;交与|hand over to;阅历|life experience;应允|consent;公允|fair;杂质|impurity
准则|standard, principle;章程|charter, rules;规章|regulations;针对|aim at;针对性|focus, relevance;之一|one of
著作|written work;显著|remarkable;组合|combination;贵族|noble;暗暗|secretly;版图|territory;单薄|thin, weak;风暴|storm
货币|currency;未曾|never;何曾|when ever?;插手|get involved, meddle;贯彻|carry out fully;沉积|deposit, settle
鱼翅|shark fin;冲击|impact, strike;冲破|break through;抵触|resist, conflict;创作|create (art);创新|innovate;举措|measure
措辞|wording;胆子|courage, nerve;抵挡|withstand;档次|grade, class;文档|document;后盾|backing, support;冻结|freeze
规范|standard, norm;师范|teacher training;反应堆|nuclear reactor;纷争|dispute;扶持|support, help;市政府|city government
恭候|await respectfully;恭维|gong1 wei5|flatter;瑰丽|magnificent;掌柜|zhang3 gui4|shopkeeper;滚滚|rolling, surging
打哈欠|da3 ha1 qian5|yawn;哈欠|ha1 qian5|yawn;权衡|weigh (options);缓和|ease up;指挥部|headquarters;恢宏|grand
慧眼|sharp eye;集团|corporation, group;排挤|push out, exclude;佳作|fine work;甲骨文|oracle bone script
艰巨|very difficult;修剪|xiu1 jian3|trim;践行|put into practice;阶级|social class;本届|this year’s, current
局面|situation;多亏|thanks to;剧烈|violent, intense;灵敏|sensitive;令人|make one (feel);司令|commander
龙头|long2 tou2|faucet, leader;遗漏|leave out;劳碌|toil;碌碌|lu4 lu4|busy, ordinary;热络|warm, friendly;媒介|medium
描绘|depict;摸索|mo1 suo3|feel one’s way;捉摸|zhuo1 mo1|figure out;开幕|open (an event);没奈何|have no choice
浓重|strong, heavy;派出|send out;赔款|pay compensation;拼写|spell;凭证|proof, receipt;任凭|no matter, let;抢占|seize
穷苦|poor;曲折|qu1 zhe2|winding, complicated;职权|authority;群岛|islands;点燃|light, ignite;松软|soft and fluffy
观赏|enjoy watching;赞赏|appreciate;房舍|house;伸展|stretch out;取胜|win;饰演|play the role of
殊不知|little did they know;上述|above-mentioned;摔打|knock, toughen up;私信|private message;归宿|final home
粉碎|crush, shatter;收缩|shrink, contract;思索|ponder;连锁|chain (stores);替代|replace;交替|alternate
挑起|tiao3 qi3|stir up;补贴|subsidy;示威|demonstrate, protest;威力|power;慰问|express sympathy;稳步|steadily
主席团|presidium;文献|literature, documents;包厢|private room, box;享有|enjoy (rights);共享|share
斜眼|sideways glance, squint;新型|new type of;思绪|train of thought;头绪|clue, main threads;天呀|oh my!
沿革|history, evolution;摇动|shake;咬定|insist;起义|uprising;日益|day by day;上映|be shown (a film)
硬是|just, stubbornly;拥护|support;悠悠|long, leisurely;忽悠|hu1 you5|con, fool someone;起源|origin;赞同|agree with
指摘|criticize;占据|occupy;高涨|surge;阵地|position, front;阵容|lineup;挣得|earn;统治|rule;大致|roughly
以致|so that (a bad result);理智|reason, rational;装置|device, install;一把抓|do everything at once;撞击|crash into
风姿|graceful bearing;综合性|comprehensive;醉心|be fascinated by;两岸|both banks, both sides;激昂|passionate
高昂|high, expensive;昂然|upright and proud;火爆|very popular;逼近|close in on;逼真|lifelike;编制|draw up
绕脖子|rao4 bo2 zi5|tricky, roundabout;仓促|hasty;心肠|heart, nature;思潮|trend of thought;风尘|travel weariness
撑腰|back (someone) up;呈报|report (to a superior);辞呈|letter of resignation;纷呈|appear one after another
愁苦|worried and distressed;统筹|plan as a whole;储量|reserves;一连串|a series of;闯祸|get into trouble;醋意|jealousy
分寸|fen1 cun5|sense of propriety;受挫|suffer a setback;搭建|put up, build;惊呆|stunned;信贷|credit
点滴|a little bit, IV drip;帝王|emperor;吊起|hang up, hoist;跌幅|size of the fall;总督|governor;督察|supervise
罪恶|evil, crime;无妨|no harm;米粉|rice noodles;奉命|be ordered to;奉行|follow (a policy);浮现|come to mind
心肝|darling, conscience;上岗|start a job;手稿|manuscript;稿件|article, draft;攻关|tackle a hard problem;孤立|isolated
股份|shares;拐子|guai3 zi5|human trafficker, crutch;涵义|meaning;涵养|self-restraint;抗旱|fight drought
毫无|not have any;耗费|use up;考核|assess;印痕|mark;恨不得|hen4 bu5 de5|wish one could;宏观|macro, big-picture
变幻|change unpredictably;隐患|hidden danger;夹杂|be mixed with;肩头|shoulder;监察|supervise;兼备|have both
剑法|swordsmanship;焦黄|brown, yellowish;洁白|pure white;截至|up to (a date);戒指|jie4 zhi5|ring;警戒|be on guard
后劲|hou4 jin4|staying power, aftereffect;劲头|jin4 tou2|energy;瓶颈|bottleneck;口径|caliber, stated position
纠结|conflicted, tangled;俱佳|all excellent;疑惧|doubt and fear;严酷|harsh;酷似|closely resemble;赖以|rely on
回廊|winding corridor;明朗|clear, bright;链接|link;牢笼|cage, trap;露出|lu4 chu1|show;履带|tank track, crawler track
步履|footsteps;迈出|take (a step);豪迈|bold;麦克风|microphone;眉目|features, clue;纳入|include in;拟定|draft
扭曲|twist, distort;许诺|promise;抛开|set aside;喷出|spray out;喷发|erupt;追捧|be crazy about;疲软|weak, sluggish
质朴|simple, honest;铺设|pu1 she4|lay (pipes, track);启示|inspiration, lesson;潜在|potential
满腔|full of (a feeling);走着瞧|zou3 zhe5 qiao2|wait and see;倾心|fall in love with;证券|securities (finance)
绒毛|soft fur, down;绒线|knitting wool;撒腿|sa1 tui3|start running;嗓门|voice (loudness);嗓子眼|throat
涉足|get into (a field);盛产|be rich in;横竖|heng2 shu5|anyway;衰落|decline;瞬时|instantaneous;透露|reveal;透过|through
号筒|horn;吞吐量|throughput;吞并|annex;可谓|you could say;清晰度|clarity;嫌疑|suspicion;祥和|peaceful;安歇|go to bed, rest
调谐|tune;提携|guide and support;领袖|leader;积蓄|savings;审讯|interrogate;央求|beg;液压|hydraulic;联姻|marry into
姻亲|in-laws;隐隐|faintly;忧伤|sad;意欲|intend to;飞跃|leap;跃居|jump to (a rank);孕育|be pregnant with, nurture
眼睁睁|helplessly watching;骤然|suddenly;诸事|everything;壮大|grow stronger;追踪|track;祖师|founder
捡漏|get a bargain by luck;化石|fossil;坐飞机|zuo4 fei1 ji1|take a plane;大姐|older sister, ma’am
妹子|mei4 zi5|girl, younger sister;不怎么|not very;开玩笑|joke;老爷|lao3 ye5|master, sir
丈人|zhang4 ren5|wife’s father;家居|home furnishings
`);

/** Crude, sexual, rare or misleading words that no card should show. */
export const hiddenWords = new Set(
  `
狗日 他妈的 走狗 狗肉 奶子 卖国 阴道 八戒 八角 四大 四下 种姓 泼妇 龟儿子 色狼 蹲大牢 草泥马 黄泛区 梅毒 混账 吊死 熊掌 土司 拨乱反正 九天 六合 三七 九成 汉子 汉白玉 三级 呢子 花呢
华达呢 制服呢 比绍 绍兴市 希尔 普希金 希拉克 肯德基 林肯 傅里叶 傅立叶 傅科摆 戚继光 孙中山 普什图 恐怖 科索沃 努比亚 科托努 好又多 玉音 骨朵 解饿 火筷子 蕉城区 美人蕉 蕉麻 赛罕区
洪山区 随州市 巩县 巩义市 昆明市 浏阳市 武汉市 江夏区 狮子山 玻璃市 巴厘岛 维也纳 华表 明朝 杂种 辛丑 正旦 震旦纪 干贝 贝母 双翅目 平滑肌 括约肌 光绪 咸丰 摄政王 大元帅 无名氏 外戚
泼皮 撒泼 泼辣 尤物 陪嫁 不豫 豫剧 吉它 效尤 频仍 刺史 舍人 殊死 理喻 罗马 丈量 大丈夫 累累 喝道 呼喝 喝采 喝彩 诸般 百般 适才 踢踏舞 踢脚板 晴雨表 且慢 且说 该死 该当 银鱼 鱼肚
猪肚 毛肚 爆肚 弹药 炸药 核爆炸 核武器 战斗机 装甲 装甲车 铅球 铅矿 铅字 盘算 毛尖 点睛 定睛 会餐 傲然 臂膊 粗笨 嘴笨 扑鼻 鼻息 铁棒 棍棒 玉米棒 登时 会谈 奏折 折子 银针 胆汁 仔猪
仔鸡 仔密 薄弱环节 肉盾 傍午 傍边 依傍 册立 花旦 锅巴 裹脚 裹胁 解嘲 姥娘 姨姥姥 哈拉 哈里 尊驾 反剪 剪子 辑录 甲鱼 脑浆 血浆 作践 恭谨 橘红 金橘 寻思 洒家 洒脱 挥洒 须眉 壁厢
胸胁 高利贷 牛脖子 脚脖子 醋酸 乙酸 寸口 头寸 方寸 下挫 踩点 硬撑 挖苦 掏腰包 工蚁 怪讶 淹博 晕菜 匀净 匀整 颖果 颖异 马扎 粘虫 粘乎乎 粘连 毒株 株连 株守 敲门砖 红妆 妆饰 刹时
古刹 刹那 一刹那 口舌 舌战 沙弥 蜂拥 右倾 反帝 反潜 榜眼 罐笼 偶极矩 力矩 菊粉 粒子 分子筛 淋巴 淋巴结 淋巴管 鼻烟壶 虹吸管 长虹 光棍 上乘 罗马数字 性交 性欲 情欲 肉欲 生猪 江猪
丰产 沉井 猴戏 猴儿 熊猴 吨级 千吨 总吨位 自嘲自解 茄科 黑糊糊 迷迷糊糊 摇手 回扣 娘子 娘俩 爷俩 女婴儿 自娱 欢娱 不肖 卧龙 蛇头 杀掉 弄瓦 拾级 好处费 言喻 理发员 拼死 婆娘 婆子
狼毫 妻儿 乙肝 乙型 乙方方 猫儿 三声 一声 狗杂种 日月 太后 太子 老子 妈的 抱负 支努干 努美阿 牌九 几希 哈希 希尔顿 三分 公寸 方铅矿 铅垂线 裤带 内裤 花鸟 妻室 虽则 虽是 完备 踢皮球
方丈 万丈 师妹 点亮 篮板 上篮 姨太太 合该 封建 刮刀 搜刮 锻铁 锻打 锻造 咬耳朵 马勺 掌勺 楚楚 痛楚 苦楚 戏称 尾羽 咱家 大棒 呆笨 饼子 如厕 乘员 粗大 粗壮 拥戴 大刀 登陆 堵死 堵截
尔后 摩尔 道姑 游逛 干咳 百日咳 忽地 虎口 不济 继位 江山 京师 军警 骄阳 骄气 首肯 肯特 哥俩 姐俩 老龄 天麻 盖帽 默然 云母 气恼 悲戚 戚戚 戚谊 诗篇 扔下 扔弃 森然 森严 公社 甚为
甚或 拾遗 人氏 柿饼 一匙 锁匙 塑性 汤药 躺倒 袜套 鞋袜 污泥 得悉 获悉 艳羡 惊羡 倾羡 羞愤 亚科 盐酸 厌弃 密钥 私钥 怨尤 尤加利 欢愉 施与 产仔 赚头 苦熬 膀子 傍黑 轻薄 微薄 分贝
贝尔 彼得 彼时 闭会 玻色子 玻璃钢 图册 史册 城池 不齿 宠信 宠幸 丑恶 刺刀 刺客 约旦 老旦 重蹈 抗敌 敌后 粉蝶 冻土 吨公里 百万吨 番号 返航 泛称 泛起 疯狗 官府 副官 王府 搞活 贡品
贡茶 冠以 憾恨 缺憾 猴精 猴急 光华 蝴蝶兰 蝴蝶花 明慧 祸害 心肌 肌体 可嘉 披甲 笔架 糟践 浇注 浇筑 泥浆 谨严 越橘 昆布 简括 郎中 公厘 巴厘 梨园 窗玻璃 粮草 干粮 走漏 怒骂 痛骂
矛头 长矛 魅惑 魅影 怎奈 大漠 陌路 赔率 盆景 布匹 匹敌 老太婆 欠身 欠佳 飘洒 洒落 傻蛋 专擅 田舍 诗文 石英 文殊 殊荣 菜蔬 肃立 肃然 宿主 桃红 马尾松 横卧 卧房 为伍 夕照 边厢 厢房
逼肖 胁从犯 胁持 胁迫 乙基 乙丑 乙未 犹疑 犹太人 迅即 迅疾 宝玉 寓所 借喻 暗喻 炸死 心窄 召见 威震 珍品 猪头 竹简 咨文 咨商 咨询员 姿色 飞奔 抄家 抄本 重臣 功臣 臣民 趁势 垂体
垂危 寸阴 顿挫 呆子 华诞 怪诞 称帝 钓具 钓客 栋梁 挑逗 提督 蹲点 蹲守 夺得 扬帆 风帆 肺泡 肺结核 蜂起 田赋 倾覆 覆灭 攻占 宫女 金龟 龟甲 恶棍 纳罕 旱烟 狠毒 海虹 虹吸 虹桥 夜壶
酒壶 混战 解惑 沉寂 夹击 庄稼汉 刀剑 火箭弹 胶体 人杰 劲力 天井 头颈 甜菊糖 黄菊 扭矩 俱全 惊惧 砍头 砍刀 夸克 负反馈 呼啦啦 无赖 出栏 烂泥 狼烟 水淋淋 活埋 贸然 眉眼 梅林 弥散
弥合 石棉 勉力 不妙 落寞 顾盼 企盼 面庞 庞杂 佩剑 吹捧 轻飘飘 飘然 扑面 欺压 步枪 机枪 小瞧 屈从 黄壤 壤土 弥撒 丧命 丧生 杀人 刹把 筛法 火舌 舌根 裁汰 埋汰 大踏步 火烫 平添 铜器
娃儿 娃娃鱼 歪风 沃尔夫 沃野 乌鱼 歇宿 谐和 枪械 群雄 因循 淹留 艳遇 饮宴 蚁酸 蚁后 抑止 浴血 晕死 鼓噪 秋燥 粘接 崭然 残株 株距 骤雨 急骤 侄孙女 侄孙 欲绝 匀实 棕黑 活捉 钻探
哈里斯 仪仗 怨气 飘飘 央告 拦阻 唱腔 逗人 讶异 肯定句
`
    .trim()
    .split(/\s/u),
);
