import { Component, OnInit, Input, ChangeDetectionStrategy } from '@angular/core';
import { Message, MessageType } from 'src/app/shared/models/message';
import { DiceRoll, DiceRollType, symbolsText } from 'src/app/shared/models/dice-roll';

// A table roll's details nest arbitrarily deep: a detail either carries a value
// or fans out into further rolls, so the flattened result mirrors that shape.
type RollValue = string | RollValue[]

interface RollDetail {
  value: string
  rolls?: Array<{ details: RollDetail[] }>
}

@Component({
    selector: 'app-message',
    templateUrl: './message.component.html',
    styleUrls: ['./message.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class MessageComponent implements OnInit {

  @Input() 
  public message!: Message;

  constructor() { }

  get isDiceRoll(): boolean {
    return this.message.type == MessageType.roll && this.message.content != null;
  }

  get isChat(): boolean {
    return this.message.type == MessageType.chat;
  }

  get isTableRoll(): boolean {
    return this.message.type == MessageType.tableRoll;
  }

  get roll(): DiceRoll {
    return this.message.content as DiceRoll;
  }

  /** What the roll's dice show besides their values, `failure 1 · success 3`; empty without. */
  get symbols(): string {
    return symbolsText(this.roll);
  }

  get rollColor(): string {
    switch (this.roll.type) {
        case DiceRollType.attack:
            return "blue";
        case DiceRollType.damage:
            return "red";
        case DiceRollType.heal:
            return "turquoise";
        case DiceRollType.check:
            return "orange";
        case DiceRollType.save:
            return "limeGreen";
        default:
            return "yellow";
    }
}

  get tableRollText(): string {
      let getRollValue = (detail: RollDetail): RollValue[] => {
          let val: RollValue[] = []
          if (detail.rolls) {
              for (let roll of detail.rolls) {
                  const details = roll.details.map(getRollValue)
                  val = val.concat(details)
              }
          } else {
              // convert markdown links to html
              let detailTxt = detail.value.replaceAll(/\[(.+?)\]\((.+?)\)/g,"<a href=\"$2\">$1</a>")
              // strip internal links
              detailTxt = detailTxt.replaceAll(/<a.*?href="(?:\/|monster|item|spell|page).*?".*?>(.*?)<\/a>/g,"$1")
              val.push(`${detailTxt}`)
          }
          return val
      }
      const tableRoll = JSON.parse(this.message.content)
      const rolls = [].concat(...tableRoll.details.map(getRollValue))
      if (tableRoll.details.length == 1 && !tableRoll.details[0].rolls) {
        return rolls[0]
      }else {
          return `<ul>${rolls.map(r=>`<li>${r}</li>`).join("")}</ul>`
      }
  }

  ngOnInit(): void {
  }

}
