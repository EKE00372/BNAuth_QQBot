using net.mamoe.mirai.@event.events;
using net.mamoe.mirai.message;
using net.mamoe.mirai.message.data;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace SmartQQTest
{
    public class MessageHandler : kotlin.jvm.functions.Function3
    {
        public object invoke(object obj1, object obj2, object obj3)
        {
            Type type = obj1.GetType();


            switch (type.Name)
            {
                case "FriendMessageEvent":
                    {
                        FriendMessageEvent friendMessageEvent = (FriendMessageEvent)obj1;

                    }
                    break;


                case "GroupMessageEvent":
                    {

                        GroupMessageEvent groupMessageEvent = (GroupMessageEvent)obj1;
                        //groupMessage.getGroup().sendMessage("测试回复");

                        if (QQBotManager.qqBot != null)
                        {
                            QQBotManager.qqBot.GroupMessageHandler(groupMessageEvent);
                        }


                    }
                    break;

                case "TempMessageEvent":
                    {
                        TempMessageEvent tempMessageEvent = (TempMessageEvent)obj1;

                    }
                    break;


                default:

                    break;
            }





            return "";
        }
    }
}
