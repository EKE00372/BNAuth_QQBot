using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using net.mamoe.mirai.@event;

namespace SmartQQTest
{
    public class MessageSubscriber : kotlin.jvm.functions.Function1
    {

        public object invoke(object obj)
        {
            MessageSubscribersBuilder messageSubscribersBuilder = (MessageSubscribersBuilder)obj;

            //throw new NotImplementedException();


            return messageSubscribersBuilder.always(new MessageHandler());
        }


    }




}
