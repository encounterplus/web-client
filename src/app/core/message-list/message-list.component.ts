import { Component, OnInit, Input, ElementRef, ViewChildren, QueryList, ViewChild, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { AppState } from 'src/app/shared/models/app-state';
// import { Lightbox } from 'ngx-lightbox';
import { DataService } from 'src/app/shared/services/data.service';
import { Utils } from 'src/app/shared/utils';
import { Message, MessageType } from 'src/app/shared/models/message';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { SessionService } from 'src/app/shared/services/session.service';
import { DiceService, diceOfMessage } from 'src/app/shared/services/dice.service';

@Component({
  selector: 'app-message-list',
  templateUrl: './message-list.component.html',
  styleUrls: ['./message-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class MessageListComponent implements OnInit {

  private scrollContainer: any;
  isNearBottom: boolean = true;

  @ViewChild('scrollframe', { static: true }) scrollFrame!: ElementRef;
  @ViewChild('messageinputarea', { static: true }) messageInputArea!: ElementRef;
  @ViewChildren('message') itemElements!: QueryList<any>;

  @Input()
  messages: Array<Message> = []

  messageInput: string = "";

  constructor(private element: ElementRef/*, private lightbox: Lightbox*/, private dataService: DataService, private sessionService: SessionService, private dice: DiceService) {
  }

  onEnter() {
    this.sendMessage();
  }

  quickRoll(r: string) {
    let rollStr = ""
    const rollRE = /^(\/r(?:oll)? )?(([0-9]+)[dD]([0-9]+)|0)?(?:(kh|kl)1?)?((?:\+|\-)[0-9]+)? ?(.*)?/;
    const m = rollRE.exec(this.messageInput);
    if (m == null) {
      return;
    }
    const [cmd, roll, num, sides, keep, mods, text] = m.slice(1);

    rollStr = cmd || "/roll ";

    let mod = 0
    if (mods) {
      mod = Number(mods)
    }
    if (r == "-") {
      mod -= 1;
    } else if (r == "+") {
      mod += 1;
    }

    if (roll) {
      if (r == sides) {
        rollStr += (Number(num) + 1).toString() + "d" + sides;
      } else if (!isNaN(Number(r))) {
        if (r == "adv" || r == "dis" || keep) {
          rollStr += "2d" + r;
        } else {
          rollStr += "1d" + r;
        }
      } else {
        if ((r == "adv" || r == "dis" || keep) && Number(num) == 1) {
          rollStr += "2d" + sides;
        } else {
          rollStr += roll;
        }
      }
    } else if (!isNaN(Number(r))) {
      rollStr += "1d" + r;
    } else if (mod != 0 || keep || r == "adv" || r == "dis") {
      rollStr += "0"
    }

    if (keep) {
      if (r == "adv" && keep != "kh") {
        rollStr += "kh1";
      } else if (r == "dis" && keep != "kl") {
        rollStr += "kl1";
      } else if (r != "adv" && r != "dis") {
        rollStr += keep;
      }
    } else if (r == "adv") {
      rollStr += "kh1";
    } else if (r == "dis") {
      rollStr += "kl1";
    }

    if (mod > 0) {
      rollStr += "+" + mod.toString();
    } else if (mod < 0) {
      rollStr += mod.toString();
    }

    if (text) {
      if (/\[.*\]/.exec(text)) {
        rollStr += " " + text;
      } else {
        rollStr += " [" + text + "]";
      }
    }
    this.messageInput = rollStr;

    //this.sendMessage();
  }

  sendMessage() {
    let text = this.messageInput || "";
    this.messageInput = "";

    if (text.trim() == "") {
      return;
    }

    if (text == "/help" || text == "/h") {
      let message: Message = {
        id: "",
        type: MessageType.chat,
        source: "Help Command",
        color: "#6e7ed7",
        created: new Date(),
        content: "Dice roll command:</br><code>/r[oll] &lt;dice notation&gt; [[title[:check|save|attack|damage]]]</code>" +
          "Examples:<br>" +
          "<code>" +
          "/r 2d20kh — advantage\n" +
          "/r 2d20kl — disadvantage\n" +
          "/r 4d6dl — drop lowest\n" +
          "<br>" +
          "/r 1d20+3 [initiative]\n" +
          "/r 1d20+3 [cha:save]\n" +
          "/r 1d20+3 [acrobatics:check]\n" +
          "/r 1d20+3 [dagger:attack]\n" +
          "/r 1d4+3 [dagger:damage]" +
          "</code>",
      };
      // this.dataService.state.messages.push(message);
      return;
    }

    console.log("sending message: " + text);

    // a signed-in client speaks as its account; the app names it so either way
    const session = this.sessionService.session();
    let name = session?.name || localStorage.getItem("userName") || "Unknown";
    let color = session?.player?.color || Utils.userColor();

    let message: Message = {
      id: "",
      type: text.startsWith("/") ? MessageType.command : MessageType.chat,
      source: name,
      color: color,
      content: text,
      created: new Date(),
    };
    if (/^\/r(oll)?\s/i.test(text)) {
      void this.roll(message);
    } else {
      this.dataService.send({ name: WSEventName.createMessage, data: message });
    }
    this.scrollToBottom();
  }

  /**
   * Sends a `/roll` command as a request: the app answers with the message it logged, whose dice
   * are thrown here while the message waits to join the log until they land.
   */
  private async roll(message: Message) {
    let answer;
    try {
      answer = await this.dataService.request(WSEventName.createMessage, message);
    } catch {
      // no answer: the log still gets the message, without dice
      return;
    }
    if (answer.name != WSEventName.messageCreated || !answer.data?.id) {
      return;
    }
    const logged = answer.data as Message;
    await this.dice.throwOwn(diceOfMessage(logged), logged.id, logged.color || this.dataService.state.userColor, this.dataService.state.runMode);
  }

  private onItemElementsChanged(): void {
    // this.scrollToBottom();
    if (this.isNearBottom) {
      this.scrollToBottom();
    }
  }

  public scrollToBottom(): void {
    this.scrollContainer.scroll({
      top: this.scrollContainer.scrollHeight,
      left: 0,
      behavior: 'smooth'
    });
  }

  public scrollToBottomInstant(): void {
    this.scrollContainer.scroll({
      top: this.scrollContainer.scrollHeight,
      left: 0
    });
  }

  private isUserNearBottom(): boolean {
    const threshold = 150;
    const position = this.scrollContainer.scrollTop + this.scrollContainer.offsetHeight;
    const height = this.scrollContainer.scrollHeight;
    return position > height - threshold;
  }

  scrolled(event: any): void {
    this.isNearBottom = this.isUserNearBottom();
  }

  ngAfterViewInit() {
    this.scrollContainer = this.scrollFrame.nativeElement;
    this.itemElements.changes.subscribe(_ => this.onItemElementsChanged());
    this.scrollToBottomInstant();
  }

  ngAfterViewChecked() {
    // console.debug('message-list component checked');
  }

  ngOnInit(): void {
  }
}
